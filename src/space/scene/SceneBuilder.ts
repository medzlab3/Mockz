import * as THREE from 'three';
import { FloorMaterialId, PanelRun, VenueSpec } from '../types';
import {
  DoorPlacement,
  getCirclePoint,
  getDoorPlacement,
  getWallFrame,
  isInsideRoom,
  resolveVenue,
  ResolvedVenue
} from '../geometry/room';
import { layoutRun, PlacedPanel } from '../geometry/panels';
import { PANEL_MATERIALS, PANEL_TRIMS } from '../panelMaterials';
import { createCarpetTexture, createConcreteTexture, createOakTexture } from './materials';
import { getCachedImage, getPanelFrontTexture, getSignTexture } from './textures';

// ─────────────────────────────────────────────────────────────
//  RoomModel — pièce 3D : sol, murs, entrée designée, panneaux.
//  Aucun état React, aucun renderer : réutilisable studio/client.
// ─────────────────────────────────────────────────────────────

const WALL_T = 0.1;
const SLAB_T = 0.08;

interface WallRecord {
  material: THREE.MeshStandardMaterial;
  meshes: THREE.Mesh[];
  centerX: number;
  centerZ: number;
  outwardX: number;
  outwardZ: number;
  opacity: number;
  targetOpacity: number;
  /** fade = mur translucide ; hide = segment retiré net (murs circulaires) */
  cut: 'fade' | 'hide';
}

export interface BuildOptions {
  runs?: PanelRun[];
  selectedPanelId?: string | null;
}

const FLOOR_STYLE: Record<FloorMaterialId, { color: number; roughness: number; metalness: number }> = {
  concrete: { color: 0xeae4d8, roughness: 0.9, metalness: 0.02 },
  oak: { color: 0xffffff, roughness: 0.72, metalness: 0.02 },
  red: { color: 0xffffff, roughness: 0.96, metalness: 0 },
  dark: { color: 0x4a463f, roughness: 0.88, metalness: 0.03 }
};

export class RoomModel {
  public readonly root = new THREE.Group();

  /** Plus grande dimension de la pièce (m) — calage lumières/ombres. */
  public maxDim = 6;

  private rv: ResolvedVenue | null = null;
  private wallRecords: WallRecord[] = [];
  private panelRecords: Array<{
    group: THREE.Group;
    x: number;
    z: number;
    outwardX: number;
    outwardZ: number;
  }> = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private floorTexCache: Partial<Record<FloorMaterialId, THREE.CanvasTexture>> = {};

  build(venue: VenueSpec, options: BuildOptions = {}): void {
    this.clear();
    const rv = resolveVenue(venue);
    this.rv = rv;
    this.maxDim = Math.max(rv.width, rv.depth, rv.wallHeight);

    this.buildFloor(rv);
    const wallBase = this.mat(
      new THREE.MeshStandardMaterial({
        color: rv.walls === 'warm' ? 0xe6d9c4 : 0xefeae1,
        roughness: 0.92,
        metalness: 0
      })
    );
    const dp = getDoorPlacement(rv);

    if (rv.shape === 'circle') {
      this.buildCircleWall(rv, wallBase, dp.theta ?? 0, dp.halfArc ?? 0);
      const g = new THREE.Group();
      const th = dp.theta ?? 0;
      g.position.set(rv.radius * Math.sin(th), 0, -rv.radius * Math.cos(th));
      g.rotation.y = -th;
      this.buildDoorDesign(g, 0, dp, rv);
      this.root.add(g);
    } else {
      (['n', 'e', 's', 'w'] as const).forEach((wall) => {
        const frame = getWallFrame(rv, wall);
        const group = new THREE.Group();
        group.position.set(frame.origin[0], 0, frame.origin[1]);
        group.rotation.y = frame.rotationY;

        const mat = this.mat(wallBase.clone());
        const meshes: THREE.Mesh[] = [];
        const extra = wall === 'n' || wall === 's' ? WALL_T : 0;
        const xMin = -extra;
        const xMax = frame.length + extra;

        const piece = (x0: number, x1: number, y0: number, y1: number) => {
          const w = x1 - x0;
          const h = y1 - y0;
          if (w <= 0.002 || h <= 0.002) return;
          const mesh = new THREE.Mesh(this.geo(new THREE.BoxGeometry(w, h, WALL_T)), mat);
          mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, -WALL_T / 2);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);
          meshes.push(mesh);
        };

        if (dp.wall === wall) {
          const s0 = Math.max(0, dp.start);
          const s1 = Math.min(frame.length, dp.end);
          piece(xMin, s0, 0, rv.wallHeight);
          piece(s1, xMax, 0, rv.wallHeight);
          piece(s0, s1, dp.height, rv.wallHeight);
          this.buildDoorDesign(group, dp.center, dp, rv);
        } else {
          piece(xMin, xMax, 0, rv.wallHeight);
        }

        this.root.add(group);
        this.wallRecords.push({
          material: mat,
          meshes,
          centerX: frame.center[0],
          centerZ: frame.center[1],
          outwardX: -frame.inward[0],
          outwardZ: -frame.inward[1],
          opacity: 1,
          targetOpacity: 1,
          cut: 'fade'
        });
      });
    }

    if (options.runs && options.runs.length > 0) {
      this.buildPanelRuns(rv, options.runs, options.selectedPanelId ?? null);
    }
  }

  /**
   * Coupe automatique : quand la caméra sort de la pièce, les murs qui la
   * séparent de l'intérieur s'effacent (translucides ou retirés).
   * `cutaway = false` fige les murs opaques (vue Face façade).
   */
  update(delta: number, cameraPosition: THREE.Vector3, cutaway = true): void {
    if (!this.rv) return;
    const outside = cutaway && !isInsideRoom(this.rv, cameraPosition.x, cameraPosition.z, -0.06);

    for (const rec of this.wallRecords) {
      const dx = cameraPosition.x - rec.centerX;
      const dz = cameraPosition.z - rec.centerZ;
      const shouldCut = outside && dx * rec.outwardX + dz * rec.outwardZ > 0.05;

      if (rec.cut === 'hide') {
        const visible = !shouldCut;
        for (const mesh of rec.meshes) {
          if (mesh.visible !== visible) mesh.visible = visible;
          if (mesh.castShadow !== visible) mesh.castShadow = visible;
        }
        continue;
      }

      const target = shouldCut ? 0.14 : 1;
      rec.targetOpacity = target;

      const speed = Math.min(1, delta * 7);
      if (Math.abs(rec.opacity - target) > 0.002) {
        rec.opacity += (target - rec.opacity) * speed;
      } else {
        rec.opacity = target;
      }

      const fading = rec.opacity < 0.995;
      const mat = rec.material;
      if (Math.abs(mat.opacity - rec.opacity) > 0.002) {
        mat.opacity = rec.opacity;
      }
      if (mat.transparent !== fading) {
        mat.transparent = fading;
        mat.depthWrite = !fading;
        mat.needsUpdate = true;
      }
      for (const mesh of rec.meshes) {
        const cast = !fading;
        if (mesh.castShadow !== cast) mesh.castShadow = cast;
      }
    }

    // Les panneaux posés sur un mur coupé s'effacent avec lui (pas de panneaux flottants)
    for (const rec of this.panelRecords) {
      const dx = cameraPosition.x - rec.x;
      const dz = cameraPosition.z - rec.z;
      const cut =
        outside && dx * rec.outwardX + dz * rec.outwardZ > 0.05;
      const visible = !cut;
      if (rec.group.visible !== visible) rec.group.visible = visible;
    }
  }

  dispose(): void {
    this.clear();
    Object.values(this.floorTexCache).forEach((tex) => tex?.dispose());
    this.floorTexCache = {};
  }

  // ── Sol & murs ────────────────────────────────────────────

  private buildFloor(rv: ResolvedVenue): void {
    let floorTex = this.floorTexCache[rv.floor];
    if (!floorTex) {
      floorTex =
        rv.floor === 'oak'
          ? createOakTexture()
          : rv.floor === 'red'
            ? createCarpetTexture()
            : createConcreteTexture();
      this.floorTexCache[rv.floor] = floorTex;
    }
    floorTex.repeat.set(
      Math.max(1, (rv.width + 0.2) / 2.6),
      Math.max(1, (rv.depth + 0.2) / 2.6)
    );

    const style = FLOOR_STYLE[rv.floor];
    const floorMat = this.mat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        color: style.color,
        roughness: style.roughness,
        metalness: style.metalness
      })
    );

    if (rv.shape === 'circle') {
      const slab = new THREE.Mesh(
        this.geo(
          new THREE.CylinderGeometry(
            rv.radius + WALL_T + 0.03,
            rv.radius + WALL_T + 0.03,
            SLAB_T,
            96
          )
        ),
        floorMat
      );
      slab.position.y = -SLAB_T / 2;
      slab.receiveShadow = true;
      this.root.add(slab);
    } else {
      const slab = new THREE.Mesh(
        this.geo(
          new THREE.BoxGeometry(
            rv.width + 2 * WALL_T + 0.06,
            SLAB_T,
            rv.depth + 2 * WALL_T + 0.06
          )
        ),
        floorMat
      );
      slab.position.y = -SLAB_T / 2;
      slab.receiveShadow = true;
      this.root.add(slab);
    }

    const groundMat = this.mat(
      new THREE.MeshStandardMaterial({ color: 0x17120c, roughness: 1, metalness: 0 })
    );
    const groundGeo = this.geo(
      new THREE.CircleGeometry(Math.max(rv.width, rv.depth) * 3.4 + 6, 64)
    );
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -SLAB_T - 0.005;
    ground.receiveShadow = true;
    this.root.add(ground);
  }

  private buildCircleWall(
    rv: ResolvedVenue,
    wallBase: THREE.MeshStandardMaterial,
    theta0: number,
    halfArc: number
  ): void {
    const thetaStart = theta0 + halfArc;
    const thetaLen = Math.PI * 2 - halfArc * 2;
    if (thetaLen <= 0.01) return;

    const innerR = rv.radius;
    const outerR = rv.radius + WALL_T;
    const H = rv.wallHeight;
    const count = Math.max(10, Math.min(56, Math.round(thetaLen * 7)));

    for (let i = 0; i < count; i++) {
      const a0 = thetaStart + (thetaLen * i) / count;
      const a1 = thetaStart + (thetaLen * (i + 1)) / count;
      const angles = [a0, (a0 + a1) / 2, a1];

      const shape = new THREE.Shape();
      angles.forEach((th, idx) => {
        const x = outerR * Math.sin(th);
        const y = outerR * Math.cos(th);
        if (idx === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
      [...angles].reverse().forEach((th) => {
        shape.lineTo(innerR * Math.sin(th), innerR * Math.cos(th));
      });
      shape.closePath();

      const geo = this.geo(
        new THREE.ExtrudeGeometry(shape, { depth: H, bevelEnabled: false, curveSegments: 1 })
      );
      geo.rotateX(-Math.PI / 2);

      const mat = this.mat(wallBase.clone());
      mat.side = THREE.DoubleSide;

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);

      const mid = (a0 + a1) / 2;
      this.wallRecords.push({
        material: mat,
        meshes: [mesh],
        centerX: rv.radius * Math.sin(mid),
        centerZ: -rv.radius * Math.cos(mid),
        outwardX: Math.sin(mid),
        outwardZ: -Math.cos(mid),
        opacity: 1,
        targetOpacity: 1,
        cut: 'hide'
      });
    }
  }

  // ── Entrée designée (Cadre / Portique / Arche / Tours) ────

  private buildDoorDesign(
    group: THREE.Group,
    sCenter: number,
    dp: DoorPlacement,
    rv: ResolvedVenue
  ): void {
    const door = rv.door;
    const width = dp.width;
    const height = dp.height;
    const hw = width / 2;
    const zBase = -WALL_T / 2 + 0.01;
    const frameDepth = WALL_T + 0.09;
    const jambW = 0.07;

    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material
    ) => {
      const mesh = new THREE.Mesh(this.geo(new THREE.BoxGeometry(w, h, d)), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    // Cadre métal minimal autour de l'ouverture (toutes les entrées)
    const bronze = this.mat(
      new THREE.MeshStandardMaterial({ color: 0x2c2318, roughness: 0.42, metalness: 0.55 })
    );
    addBox(jambW, height, frameDepth, sCenter - hw - jambW / 2 + 0.015, height / 2, zBase, bronze);
    addBox(jambW, height, frameDepth, sCenter + hw + jambW / 2 - 0.015, height / 2, zBase, bronze);
    addBox(width + jambW, 0.07, frameDepth, sCenter, height + 0.035, zBase, bronze);

    if (door.design === 'frame') return;

    const brandColor = door.color || '#ffc300';
    const brand = this.mat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(brandColor),
        roughness: 0.46,
        metalness: 0.08
      })
    );
    const signText = door.sign?.trim() ?? '';

    // Enseigne : deux faces planes (intérieur + extérieur) pour un texte lisible des deux côtés
    const addSignFaces = (
      w: number,
      h: number,
      x: number,
      y: number,
      zCenter: number,
      boxDepth: number
    ) => {
      if (!signText) return;
      const signMat = this.mat(
        new THREE.MeshStandardMaterial({
          map: getSignTexture(signText, brandColor),
          roughness: 0.5,
          metalness: 0.05
        })
      );
      const signGeo = this.geo(new THREE.PlaneGeometry(w, h));
      const inner = new THREE.Mesh(signGeo, signMat);
      inner.position.set(x, y, zCenter + boxDepth / 2 + 0.003);
      inner.userData.entity = { type: 'sign' };
      group.add(inner);
      const outer = new THREE.Mesh(signGeo, signMat);
      outer.position.set(x, y, zCenter - boxDepth / 2 - 0.003);
      outer.rotation.y = Math.PI;
      group.add(outer);
    };

    if (door.design === 'portal') {
      const colW = 0.3;
      const depth = 0.26;
      const zLocal = -WALL_T / 2 + 0.03;
      const colH = height + 0.55;
      addBox(colW, colH, depth, sCenter - hw - colW / 2, colH / 2, zLocal, brand);
      addBox(colW, colH, depth, sCenter + hw + colW / 2, colH / 2, zLocal, brand);
      addBox(width + 2 * colW + 0.08, 0.52, depth + 0.02, sCenter, height + 0.26, zLocal, brand);
      addSignFaces(width + 2 * colW - 0.1, 0.38, sCenter, height + 0.26, zLocal, depth + 0.02);
      return;
    }

    if (door.design === 'arch') {
      const pilW = 0.18;
      const depth = 0.22;
      const zLocal = -WALL_T / 2 + 0.02;
      const pilH = height + 0.06;
      addBox(pilW, pilH, depth, sCenter - hw - pilW / 2, pilH / 2, zLocal, brand);
      addBox(pilW, pilH, depth, sCenter + hw + pilW / 2, pilH / 2, zLocal, brand);

      const innerR = hw + 0.02;
      const outerR = hw + 0.24;
      const archCenterY = height - 0.02;
      const segs = 28;
      const shape = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const a = (Math.PI * i) / segs;
        const x = outerR * Math.cos(a);
        const y = outerR * Math.sin(a);
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const a = (Math.PI * i) / segs;
        shape.lineTo(innerR * Math.cos(a), innerR * Math.sin(a));
      }
      shape.closePath();

      const archGeo = this.geo(
        new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
      );
      archGeo.translate(sCenter, archCenterY, zLocal - depth / 2);
      const archMesh = new THREE.Mesh(archGeo, brand);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      group.add(archMesh);

      if (signText) {
        const plaqueY = height + 0.18;
        addBox(width + 0.16, 0.34, 0.09, sCenter, plaqueY, zLocal + 0.06, brand);
        addSignFaces(width, 0.24, sCenter, plaqueY, zLocal + 0.06, 0.09);
      }
      return;
    }

    // tower — deux tours brandées + bandeau d'enseigne (référence Village Maggi)
    const towerW = 0.5;
    const depth = 0.36;
    const zLocal = -WALL_T / 2 + 0.04;
    const towerH = Math.min(rv.wallHeight + 0.85, height + 1.05);
    const towerOffset = hw + towerW / 2 + 0.02;
    addBox(towerW, towerH, depth, sCenter - towerOffset, towerH / 2, zLocal, brand);
    addBox(towerW, towerH, depth, sCenter + towerOffset, towerH / 2, zLocal, brand);

    const capMat = this.mat(
      new THREE.MeshStandardMaterial({ color: 0x241c14, roughness: 0.5, metalness: 0.4 })
    );
    addBox(towerW + 0.06, 0.08, depth + 0.06, sCenter - towerOffset, towerH + 0.04, zLocal, capMat);
    addBox(towerW + 0.06, 0.08, depth + 0.06, sCenter + towerOffset, towerH + 0.04, zLocal, capMat);

    const headerW = width + 2 * towerW + 0.12;
    const headerH = 0.6;
    const headerCenterY = Math.min(towerH - headerH / 2 - 0.06, height + 0.78);
    // Bandeau plus profond que les tours : l'enseigne reste lisible des deux côtés
    addBox(headerW, headerH, 0.48, sCenter, headerCenterY, zLocal, brand);
    addSignFaces(headerW - 0.16, headerH - 0.16, sCenter, headerCenterY, zLocal, 0.48);
  }

  // ── Panneaux ──────────────────────────────────────────────

  private wallPose(
    rv: ResolvedVenue,
    wall: PanelRun['wall'],
    s: number,
    inwardOffset: number
  ): { x: number; z: number; rotationY: number } {
    if (rv.shape === 'circle') {
      const cp = getCirclePoint(rv, s);
      return {
        x: cp.x + cp.inward[0] * inwardOffset,
        z: cp.z + cp.inward[1] * inwardOffset,
        rotationY: cp.rotationY
      };
    }
    const frame = getWallFrame(rv, wall);
    return {
      x: frame.origin[0] + frame.tangent[0] * s + frame.inward[0] * inwardOffset,
      z: frame.origin[1] + frame.tangent[1] * s + frame.inward[1] * inwardOffset,
      rotationY: frame.rotationY
    };
  }

  private buildPanelRuns(
    rv: ResolvedVenue,
    runs: PanelRun[],
    selectedPanelId: string | null
  ): void {
    const runsGroup = new THREE.Group();
    this.root.add(runsGroup);
    const pillarMat = this.mat(
      new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.42, metalness: 0.5 })
    );

    for (const run of runs) {
      const layout = layoutRun(rv, run);
      const placed = layout.placed;

      if (run.pillar) {
        for (let i = 1; i < placed.length; i++) {
          const prev = placed[i - 1];
          const cur = placed[i];
          if (prev.spanIndex !== cur.spanIndex) continue;
          const h = Math.max(prev.height, cur.height);
          const boundary = (prev.sEnd + cur.sStart) / 2;
          const pose = this.wallPose(rv, run.wall, boundary, run.depth / 2 + 0.008);
          const pillar = new THREE.Mesh(
            this.geo(new THREE.BoxGeometry(run.pillarWidth, h, run.depth + 0.05)),
            pillarMat
          );
          pillar.position.set(pose.x, h / 2, pose.z);
          pillar.rotation.y = pose.rotationY;
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          runsGroup.add(pillar);
        }
      }

      const rectFrame = rv.shape === 'circle' ? null : getWallFrame(rv, run.wall);

      for (const placedPanel of placed) {
        const outward: [number, number] = rectFrame
          ? [-rectFrame.inward[0], -rectFrame.inward[1]]
          : (() => {
              const len = Math.hypot(placedPanel.x, placedPanel.z) || 1;
              return [placedPanel.x / len, placedPanel.z / len];
            })();

        const group = this.buildPanel(
          run,
          placedPanel,
          placedPanel.panel.id === selectedPanelId,
          runsGroup
        );
        this.panelRecords.push({
          group,
          x: placedPanel.x,
          z: placedPanel.z,
          outwardX: outward[0],
          outwardZ: outward[1]
        });
      }
    }
  }

  private buildPanel(
    run: PanelRun,
    placed: PlacedPanel,
    selected: boolean,
    parent: THREE.Group
  ): THREE.Group {
    const panel = placed.panel;
    const spec = PANEL_MATERIALS[panel.material];
    const depth = run.depth;
    const visual = panel.visual && panel.visual.assetId ? panel.visual : null;
    const isCutout = !!visual && visual.alphaMode === 'cutout';
    const entity = { type: 'panel' as const, id: panel.id };

    const group = new THREE.Group();
    group.position.set(placed.x, placed.y, placed.z);
    group.rotation.y = placed.rotationY;
    group.userData.entity = entity;

    // Corps du panneau (sauf découpe : seule la face imprimée existe)
    if (!isCutout) {
      const bodyMat = this.mat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(spec.baseColor),
          roughness: spec.roughness,
          metalness: spec.metalness
        })
      );
      const body = new THREE.Mesh(
        this.geo(new THREE.BoxGeometry(panel.width, panel.height, depth)),
        bodyMat
      );
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData.entity = entity;
      group.add(body);
    }

    // Face avant (visuel baké : impression opaque ou découpe alpha)
    const frontTex =
      visual && getCachedImage(visual.assetId)
        ? getPanelFrontTexture({
            assetId: visual.assetId,
            panelWidth: panel.width,
            panelHeight: panel.height,
            fit: visual.fit,
            alphaMode: visual.alphaMode,
            baseColor: spec.baseColor
          })
        : null;

    let frontMat: THREE.MeshStandardMaterial;
    if (frontTex) {
      frontMat = this.mat(
        new THREE.MeshStandardMaterial({
          map: frontTex,
          transparent: isCutout,
          alphaTest: isCutout ? 0.02 : 0,
          roughness: spec.roughness,
          metalness: spec.metalness,
          side: isCutout ? THREE.DoubleSide : THREE.FrontSide,
          emissive: panel.material === 'backlit' ? new THREE.Color(0xffffff) : undefined,
          emissiveMap: panel.material === 'backlit' ? frontTex : null,
          emissiveIntensity: panel.material === 'backlit' ? 0.4 : 0
        })
      );
    } else {
      frontMat = this.mat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(spec.baseColor),
          roughness: spec.roughness,
          metalness: spec.metalness,
          side: isCutout ? THREE.DoubleSide : THREE.FrontSide
        })
      );
    }

    const frontZ = isCutout ? 0 : depth / 2 + 0.002;
    const front = new THREE.Mesh(
      this.geo(new THREE.PlaneGeometry(panel.width, panel.height)),
      frontMat
    );
    front.position.set(0, 0, frontZ);
    front.castShadow = false;
    front.receiveShadow = !isCutout;
    front.userData.entity = entity;
    group.add(front);

    // Bords (alu / bois) : cadre fin autour de la face avant
    if (panel.trim !== 'none') {
      const trimSpec = PANEL_TRIMS[panel.trim];
      const trimMat = this.mat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(trimSpec.color),
          roughness: trimSpec.roughness,
          metalness: trimSpec.metalness
        })
      );
      const bar = 0.035;
      const zTrim = (isCutout ? 0 : depth / 2) + 0.012;
      const addTrim = (w: number, h: number, x: number, y: number) => {
        const mesh = new THREE.Mesh(
          this.geo(new THREE.BoxGeometry(w, h, 0.026)),
          trimMat
        );
        mesh.position.set(x, y, zTrim);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.entity = entity;
        group.add(mesh);
      };
      addTrim(panel.width, bar, 0, panel.height / 2 - bar / 2);
      addTrim(panel.width, bar, 0, -panel.height / 2 + bar / 2);
      addTrim(bar, Math.max(0.02, panel.height - bar * 2), -panel.width / 2 + bar / 2, 0);
      addTrim(bar, Math.max(0.02, panel.height - bar * 2), panel.width / 2 - bar / 2, 0);
    }

    // Surbrillance de sélection (éditeur)
    if (selected) {
      const outlineMat = this.mat(new THREE.LineBasicMaterial({ color: 0xffc300 }));
      const boxGeo = this.geo(
        new THREE.BoxGeometry(
          panel.width + 0.05,
          panel.height + 0.05,
          Math.max(depth, 0.06) + 0.05
        )
      );
      const edgeGeo = new THREE.EdgesGeometry(boxGeo);
      this.geometries.push(edgeGeo);
      const outline = new THREE.LineSegments(edgeGeo, outlineMat);
      outline.renderOrder = 2;
      group.add(outline);
    }

    parent.add(group);
    return group;
  }

  // ── Gestion mémoire ───────────────────────────────────────

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private clear(): void {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries = [];
    this.materials = [];
    this.wallRecords = [];
    this.panelRecords = [];
    this.rv = null;
  }
}
