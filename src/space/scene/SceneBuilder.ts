import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import {
  AnnexSpace,
  DoorSpec,
  FloorMaterialId,
  FreePanelItem,
  FurnitureItem,
  Panel,
  PanelRun,
  PanelShapeKind,
  PanelVisual,
  SceneEntity,
  SpaceCommentPin,
  VenueSpec
} from '../types';
import {
  DoorPlacement,
  getDoorPlacement,
  getVenueWallIds,
  getWallFrame,
  resolveVenue,
  ResolvedVenue
} from '../geometry/room';
import { getPillarPlacements, layoutRun, PlacedPanel } from '../geometry/panels';
import { getAnnexBounds, resolveAnnex } from '../geometry/annexes';
import {
  panelProfile,
  panelProfileExtent,
  panelSurfaceAt
} from '../geometry/panelShapes';
import { PANEL_MATERIALS, PANEL_TRIMS } from '../panelMaterials';
import { createCarpetTexture, createConcreteTexture, createOakTexture } from './materials';
import {
  getCachedImage,
  getCommentPinTexture,
  getLogoSignTexture,
  getPanelFrontTexture,
  getPanelNumberTexture,
  getSignTexture
} from './textures';
import { decodeSvgDataUrl } from '../utils/svg';
import { buildFurniture } from './furniture';

// ─────────────────────────────────────────────────────────────
//  RoomModel — pièce 3D : sol, murs (masquables), entrée designée
//  (jusqu'au portail SVG extrudé), panneaux double-face.
//  Les murs restent opaques : pas de transparence automatique.
// ─────────────────────────────────────────────────────────────

const WALL_T = 0.1;
const SLAB_T = 0.08;

export interface BuildOptions {
  runs?: PanelRun[];
  selectedPanelId?: string | null;
  /** Entité sélectionnée (panneau mural, mobilier ou panneau libre). */
  selectedEntityId?: string | null;
  /** Sélection multiple de mobilier / panneaux libres. */
  selectedEntityIds?: string[];
  assetData?: Record<string, string>;
  /** Affiche les numéros 1, 2, 3… sur les panneaux (éditeur ; masqué côté client/export). */
  showPanelNumbers?: boolean;
  /** Mobilier, paillote, figuration posés au sol. */
  furniture?: FurnitureItem[];
  /** Panneaux libres (stands) hors murs. */
  freePanels?: FreePanelItem[];
  /** Espaces secondaires séparés (espace prière, annexe…). */
  annexes?: AnnexSpace[];
  /** Espace actif (principal ou annexe) à mettre en évidence. */
  activeSpaceId?: string | null;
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

  private assetData: Record<string, string> = {};
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private floorTexCache: Partial<Record<FloorMaterialId, THREE.CanvasTexture>> = {};
  private showPanelNumbers = true;
  private panelBadgeNodes: THREE.Object3D[] = [];
  private panelGroups = new Map<
    string,
    { group: THREE.Group; width: number; height: number; depth: number }
  >();
  private commentPinsGroup: THREE.Group | null = null;
  private pinMaterials: THREE.Material[] = [];

  build(venue: VenueSpec, options: BuildOptions = {}): void {
    this.clear();
    const rv = resolveVenue(venue);
    this.assetData = options.assetData ?? {};
    this.showPanelNumbers = options.showPanelNumbers ?? true;
    const annexes = options.annexes ?? [];
    let maxDim = Math.max(rv.width, rv.depth, rv.wallHeight);
    for (const annex of annexes) {
      const b = getAnnexBounds(annex);
      const arv = resolveAnnex(annex);
      maxDim = Math.max(
        maxDim,
        Math.abs(b.minX),
        Math.abs(b.maxX),
        Math.abs(b.minZ),
        Math.abs(b.maxZ),
        b.maxX - b.minX,
        b.maxZ - b.minZ,
        arv.wallHeight
      );
    }
    this.maxDim = maxDim;
    const hidden = new Set(rv.hiddenWalls);

    this.buildFloor(rv);
    this.buildAnnexes(annexes, options.activeSpaceId ?? null);

    const wallColor = rv.walls === 'warm' ? 0xe6d9c4 : 0xefeae1;

    if (rv.shape === 'circle') {
      if (!hidden.has('circle')) {
        const circleMat = this.mat(
          new THREE.MeshStandardMaterial({
            color: wallColor,
            roughness: 0.92,
            metalness: 0,
            side: THREE.DoubleSide
          })
        );
        this.buildCircleWall(rv, circleMat);
      }
      for (const door of rv.doors) {
        const dp = getDoorPlacement(rv, door);
        const g = new THREE.Group();
        const th = dp.theta ?? 0;
        g.position.set(rv.radius * Math.sin(th), 0, -rv.radius * Math.cos(th));
        g.rotation.y = -th;
        this.buildDoorDesign(g, 0, dp, rv, door);
        this.root.add(g);
      }
    } else {
      getVenueWallIds(rv).forEach((wall) => {
        const frame = getWallFrame(rv, wall);
        const group = new THREE.Group();
        group.position.set(frame.origin[0], 0, frame.origin[1]);
        group.rotation.y = frame.rotationY;

        const wallDoors = rv.doors
          .map((door) => ({ door, dp: getDoorPlacement(rv, door) }))
          .filter((entry) => entry.dp.wall === wall)
          .sort((a, b) => a.dp.start - b.dp.start);

        if (!hidden.has(wall)) {
          const wallMat = this.mat(
            new THREE.MeshStandardMaterial({
              color: wallColor,
              roughness: 0.92,
              metalness: 0
            })
          );
          const extra =
            rv.shape === 'polygon' ? WALL_T : wall === 'n' || wall === 's' ? WALL_T : 0;
          const xMin = -extra;
          const xMax = frame.length + extra;

          const piece = (x0: number, x1: number, y0: number, y1: number) => {
            const w = x1 - x0;
            const h = y1 - y0;
            if (w <= 0.002 || h <= 0.002) return;
            const mesh = new THREE.Mesh(this.geo(new THREE.BoxGeometry(w, h, WALL_T)), wallMat);
            mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, -WALL_T / 2);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
          };

          let cursor = xMin;
          for (const { dp } of wallDoors) {
            const s0 = Math.max(0, Math.min(frame.length, dp.start));
            const s1 = Math.max(s0, Math.min(frame.length, dp.end));
            piece(cursor, s0, 0, rv.wallHeight);
            piece(s0, s1, dp.height, rv.wallHeight);
            cursor = Math.max(cursor, s1);
          }
          piece(cursor, xMax, 0, rv.wallHeight);
        }

        for (const { door, dp } of wallDoors) {
          this.buildDoorDesign(group, dp.center, dp, rv, door);
        }
        if (group.children.length > 0) this.root.add(group);
      });
    }

    if (options.runs && options.runs.length > 0) {
      this.buildPanelRuns(rv, options.runs, options.selectedPanelId ?? null);
    }
    const selectedEntities = new Set<string>(
      options.selectedEntityIds && options.selectedEntityIds.length > 0
        ? options.selectedEntityIds
        : options.selectedEntityId
          ? [options.selectedEntityId]
          : []
    );
    if (options.freePanels && options.freePanels.length > 0) {
      this.buildFreePanels(options.freePanels, selectedEntities);
    }
    if (options.furniture && options.furniture.length > 0) {
      this.buildFurnitureItems(options.furniture, selectedEntities);
    }
  }

  /** Masque/affiche les numéros de panneaux (ex. export PNG sans badges). */
  setPanelNumbersVisible(visible: boolean): void {
    this.showPanelNumbers = visible;
    for (const node of this.panelBadgeNodes) node.visible = visible;
  }

  // ── Ancres & épingles de commentaires ─────────────────────

  /** Convertit un point monde touchant un panneau en coordonnées locales (u,v ∈ 0..1). */
  computePanelAnchor(
    panelId: string,
    worldPoint: THREE.Vector3,
    faceHint?: 'inner' | 'outer'
  ): { face: 'inner' | 'outer'; u: number; v: number; world: THREE.Vector3 } | null {
    const rec = this.panelGroups.get(panelId);
    if (!rec) return null;
    rec.group.updateWorldMatrix(true, false);
    const local = rec.group.worldToLocal(worldPoint.clone());
    const face: 'inner' | 'outer' = faceHint ?? (local.z >= 0 ? 'inner' : 'outer');
    const u = Math.max(0, Math.min(1, local.x / Math.max(0.001, rec.width) + 0.5));
    const v = Math.max(0, Math.min(1, local.y / Math.max(0.001, rec.height) + 0.5));
    const anchorWorld = this.getPanelAnchorWorld(panelId, face, u, v) ?? worldPoint.clone();
    return { face, u, v, world: anchorWorld };
  }

  /** Position monde d'une ancre (u,v) sur la face d'un panneau. */
  getPanelAnchorWorld(
    panelId: string,
    face: 'inner' | 'outer',
    u: number,
    v: number
  ): THREE.Vector3 | null {
    const rec = this.panelGroups.get(panelId);
    if (!rec) return null;
    const z = (face === 'inner' ? 1 : -1) * (rec.depth / 2 + 0.008);
    const local = new THREE.Vector3(
      (u - 0.5) * rec.width,
      (v - 0.5) * rec.height,
      z
    );
    rec.group.updateWorldMatrix(true, false);
    return rec.group.localToWorld(local);
  }

  /** Affiche/masque les épingles de commentaires (numérotées) dans la scène. */
  setCommentPins(pins: SpaceCommentPin[]): void {
    if (this.commentPinsGroup) {
      this.root.remove(this.commentPinsGroup);
      this.commentPinsGroup = null;
    }
    for (const mat of this.pinMaterials) mat.dispose();
    this.pinMaterials = [];
    if (!pins || pins.length === 0) return;

    const group = new THREE.Group();
    group.name = 'comment-pins';
    this.root.add(group);
    this.commentPinsGroup = group;
    const size = Math.max(0.22, Math.min(0.6, this.maxDim * 0.03));

    for (const pin of pins) {
      let pos = this.getPanelAnchorWorld(
        pin.anchor.panelId,
        pin.anchor.face,
        pin.anchor.u,
        pin.anchor.v
      );
      if (!pos && pin.anchor.fallback) pos = new THREE.Vector3(...pin.anchor.fallback);
      if (!pos) continue;
      const tex = getCommentPinTexture(pin.number, !!pin.resolved, !!pin.active);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false
      });
      this.pinMaterials.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(pos);
      sprite.scale.set(size, size, 1);
      sprite.renderOrder = 30;
      sprite.raycast = () => {};
      group.add(sprite);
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
    } else if (rv.shape === 'polygon' && rv.polygonPoints && rv.polygonPoints.length >= 3) {
      // Dalle polygonale : extrusion de la forme réelle, UV en mètres (repeat 1/2,6 m)
      floorTex.repeat.set(1 / 2.6, 1 / 2.6);
      const shape = new THREE.Shape();
      rv.polygonPoints.forEach((p, idx) => {
        if (idx === 0) shape.moveTo(p.x, -p.z);
        else shape.lineTo(p.x, -p.z);
      });
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: SLAB_T,
        bevelEnabled: false,
        curveSegments: 1
      });
      geo.rotateX(-Math.PI / 2);
      const slab = new THREE.Mesh(this.geo(geo), floorMat);
      slab.position.y = -SLAB_T;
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
      new THREE.CircleGeometry(Math.max(rv.width, rv.depth, this.maxDim) * 3.4 + 6, 64)
    );
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -SLAB_T - 0.005;
    ground.receiveShadow = true;
    this.root.add(ground);
  }

  /** Espaces secondaires : dalle au sol, cloisons basses ou hautes réglables. */
  private buildAnnexes(annexes: AnnexSpace[], activeSpaceId: string | null): void {
    for (const annex of annexes) {
      const rv = resolveAnnex(annex);
      const g = new THREE.Group();
      g.position.set(annex.x, 0, annex.z);
      g.userData.entity = { type: 'annex', id: annex.id };
      this.root.add(g);
      if (activeSpaceId === annex.id) {
        const h = Math.max(0.7, rv.wallHeight);
        this.addEntityOutline(
          g,
          rv.shape === 'circle' ? rv.radius * 2 : rv.width,
          h,
          rv.shape === 'circle' ? rv.radius * 2 : rv.depth,
          h / 2
        );
      }

      let floorTex =
        rv.floor === 'oak'
          ? createOakTexture()
          : rv.floor === 'red'
            ? createCarpetTexture()
            : createConcreteTexture();
      if (rv.shape === 'polygon' && rv.polygonPoints && rv.polygonPoints.length >= 3) {
        floorTex.repeat.set(1 / 2.6, 1 / 2.6);
      } else {
        floorTex.repeat.set(
          Math.max(1, (rv.width + 0.2) / 2.6),
          Math.max(1, (rv.depth + 0.2) / 2.6)
        );
      }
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
        g.add(slab);
      } else if (rv.shape === 'polygon' && rv.polygonPoints && rv.polygonPoints.length >= 3) {
        const shape = new THREE.Shape();
        rv.polygonPoints.forEach((p, idx) => {
          if (idx === 0) shape.moveTo(p.x, -p.z);
          else shape.lineTo(p.x, -p.z);
        });
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: SLAB_T,
          bevelEnabled: false,
          curveSegments: 1
        });
        geo.rotateX(-Math.PI / 2);
        const slab = new THREE.Mesh(this.geo(geo), floorMat);
        slab.position.y = -SLAB_T;
        slab.receiveShadow = true;
        g.add(slab);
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
        g.add(slab);
      }

      const h = Math.max(0, rv.wallHeight);
      if (h <= 0.03) continue;
      const wallColor = rv.walls === 'warm' ? 0xe6d9c4 : 0xefeae1;
      const wallMat = this.mat(
        new THREE.MeshStandardMaterial({
          color: wallColor,
          roughness: 0.92,
          metalness: 0,
          side: THREE.DoubleSide
        })
      );

      const annexDoors = annex.doors ?? [];
      const doorMat = this.mat(
        new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.62, metalness: 0.06 })
      );
      const frameMat = this.mat(
        new THREE.MeshStandardMaterial({ color: 0x201812, roughness: 0.55, metalness: 0.08 })
      );
      const brassMat = this.mat(
        new THREE.MeshStandardMaterial({ color: 0xffc300, roughness: 0.3, metalness: 0.65 })
      );
      const addDoorAssembly = (
        px: number,
        pz: number,
        angle: number,
        dw: number,
        dh: number
      ) => {
        const grp = new THREE.Group();
        grp.position.set(px, 0, pz);
        grp.rotation.y = angle;
        const leaf = new THREE.Mesh(
          this.geo(new THREE.BoxGeometry(dw, dh, 0.05)),
          doorMat
        );
        leaf.position.set(0, dh / 2, 0);
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        grp.add(leaf);
        const jambW = 0.065;
        const jambH = Math.min(h, dh + 0.07);
        const jambD = 0.13;
        for (const sx of [-1, 1]) {
          const jamb = new THREE.Mesh(
            this.geo(new THREE.BoxGeometry(jambW, jambH, jambD)),
            frameMat
          );
          jamb.position.set(sx * (dw / 2 + jambW / 2), jambH / 2, 0);
          jamb.castShadow = true;
          grp.add(jamb);
        }
        const lintel = new THREE.Mesh(
          this.geo(new THREE.BoxGeometry(dw + jambW * 2, 0.075, jambD)),
          frameMat
        );
        lintel.position.set(0, Math.min(h, dh + 0.075 / 2 + 0.01), 0);
        grp.add(lintel);
        const knob = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.036, 10, 8)), brassMat);
        knob.position.set(dw * 0.32, Math.min(dh * 0.5, 0.95), 0.055);
        grp.add(knob);
        g.add(grp);
      };
      const addFlatWall = (
        p0x: number,
        p0z: number,
        p1x: number,
        p1z: number,
        wallId: string
      ) => {
        const dx = p1x - p0x;
        const dz = p1z - p0z;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) return;
        const ux = dx / len;
        const uz = dz / len;
        const angle = Math.atan2(-dz, dx);
        const openings = annexDoors
          .filter((d) => d.wall === wallId)
          .map((d) => {
            const w = Math.max(0.5, Math.min(d.width, len - 0.25));
            const dh = Math.max(0.35, Math.min(d.height, Math.max(0.35, h - 0.1)));
            const c = Math.max(w / 2, Math.min(len - w / 2, d.offset * len));
            return { s0: c - w / 2, s1: c + w / 2, c, w, dh };
          })
          .sort((a, b) => a.s0 - b.s0);
        const addPiece = (s0: number, s1: number, y0: number, y1: number) => {
          const pw = s1 - s0;
          const ph = y1 - y0;
          if (pw <= 0.002 || ph <= 0.002) return;
          const mesh = new THREE.Mesh(this.geo(new THREE.BoxGeometry(pw, ph, WALL_T)), wallMat);
          const mid = (s0 + s1) / 2;
          mesh.position.set(p0x + ux * mid, (y0 + y1) / 2, p0z + uz * mid);
          mesh.rotation.y = angle;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          g.add(mesh);
        };
        if (openings.length === 0) {
          addPiece(0, len, 0, h);
          return;
        }
        let cursor = 0;
        for (const op of openings) {
          if (op.s0 > cursor) addPiece(cursor, op.s0, 0, h);
          if (op.dh < h) addPiece(op.s0, op.s1, op.dh, h);
          cursor = Math.max(cursor, op.s1);
          addDoorAssembly(p0x + ux * op.c, p0z + uz * op.c, angle, op.w, op.dh);
        }
        if (cursor < len) addPiece(cursor, len, 0, h);
      };

      if (rv.shape === 'circle') {
        const circleDoors = annexDoors.filter((d) => d.wall === 'circle');
        if (circleDoors.length === 0) {
          const ring = new THREE.Mesh(
            this.geo(
              new THREE.CylinderGeometry(
                rv.radius + WALL_T / 2,
                rv.radius + WALL_T / 2,
                h,
                96,
                1,
                true
              )
            ),
            wallMat
          );
          ring.position.y = h / 2;
          ring.castShadow = true;
          ring.receiveShadow = true;
          g.add(ring);
        } else {
          const P = Math.PI * 2;
          const blocked: Array<[number, number]> = [];
          const arcs = circleDoors.map((d) => {
            const dh = Math.max(0.35, Math.min(d.height, Math.max(0.35, h - 0.1)));
            const w = Math.max(0.5, Math.min(d.width, rv.radius * 1.75));
            const half = w / 2 / Math.max(0.1, rv.radius);
            const theta = ((d.offset % 1) + 1) % 1 * P;
            let a = theta - half;
            let b = theta + half;
            if (a < 0) {
              blocked.push([a + P, P]);
              blocked.push([0, b]);
            } else if (b > P) {
              blocked.push([a, P]);
              blocked.push([0, b - P]);
            } else {
              blocked.push([a, b]);
            }
            return { theta, half, w, dh };
          });
          blocked.sort((x, y) => x[0] - y[0]);
          const merged: Array<[number, number]> = [];
          for (const [a, b] of blocked) {
            const last = merged[merged.length - 1];
            if (last && a <= last[1] + 1e-6) last[1] = Math.max(last[1], b);
            else merged.push([a, b]);
          }
          const free: Array<[number, number]> = [];
          let cur = 0;
          for (const [a, b] of merged) {
            if (a - cur > 1e-4) free.push([cur, a]);
            cur = Math.max(cur, b);
          }
          if (P - cur > 1e-4) free.push([cur, P]);
          const ringR = rv.radius + WALL_T / 2;
          for (const [a, b] of free) {
            const len = b - a;
            if (len < 0.002) continue;
            const seg = Math.max(6, Math.min(180, Math.ceil(len * Math.max(8, rv.radius * 1.5))));
            const ring = new THREE.Mesh(
              this.geo(
                new THREE.CylinderGeometry(ringR, ringR, h, seg, 1, true, a, len)
              ),
              wallMat
            );
            ring.position.y = h / 2;
            ring.castShadow = true;
            ring.receiveShadow = true;
            g.add(ring);
          }
          for (const arc of arcs) {
            if (arc.dh < h - 0.02) {
              const seg = Math.max(4, Math.ceil(arc.half * 2 * rv.radius * 10));
              const lintel = new THREE.Mesh(
                this.geo(
                  new THREE.CylinderGeometry(
                    ringR,
                    ringR,
                    h - arc.dh,
                    seg,
                    1,
                    true,
                    arc.theta - arc.half,
                    arc.half * 2
                  )
                ),
                wallMat
              );
              lintel.position.y = arc.dh + (h - arc.dh) / 2;
              lintel.castShadow = true;
              lintel.receiveShadow = true;
              g.add(lintel);
            }
            addDoorAssembly(
              rv.radius * Math.sin(arc.theta),
              rv.radius * Math.cos(arc.theta),
              arc.theta,
              arc.w,
              arc.dh
            );
          }
        }
      } else if (rv.shape === 'polygon' && rv.polygonPoints && rv.polygonPoints.length >= 3) {
        const pts = rv.polygonPoints;
        for (let i = 0; i < pts.length; i += 1) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const wallId = `edge-${i}`;
          if (annexDoors.some((d) => d.wall === wallId)) {
            addFlatWall(a.x, a.z, b.x, b.z, wallId);
            continue;
          }
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const len = Math.max(0.1, Math.hypot(dx, dz));
          const wall = new THREE.Mesh(
            this.geo(new THREE.BoxGeometry(len, h, WALL_T)),
            wallMat
          );
          wall.position.set((a.x + b.x) / 2, h / 2, (a.z + b.z) / 2);
          wall.rotation.y = Math.atan2(-dz, dx);
          wall.castShadow = true;
          wall.receiveShadow = true;
          g.add(wall);
        }
      } else {
        const w = rv.width;
        const d = rv.depth;
        const addBox = (bw: number, bd: number, px: number, pz: number) => {
          const wall = new THREE.Mesh(this.geo(new THREE.BoxGeometry(bw, h, bd)), wallMat);
          wall.position.set(px, h / 2, pz);
          wall.castShadow = true;
          wall.receiveShadow = true;
          g.add(wall);
        };
        const rectWalls: Array<{
          id: string;
          box: [number, number, number, number];
          p0: [number, number];
          p1: [number, number];
        }> = [
          {
            id: 'n',
            box: [w + WALL_T * 2, WALL_T, 0, -d / 2 - WALL_T / 2],
            p0: [-w / 2, -d / 2],
            p1: [w / 2, -d / 2]
          },
          {
            id: 's',
            box: [w + WALL_T * 2, WALL_T, 0, d / 2 + WALL_T / 2],
            p0: [-w / 2, d / 2],
            p1: [w / 2, d / 2]
          },
          {
            id: 'w',
            box: [WALL_T, d, -w / 2 - WALL_T / 2, 0],
            p0: [-w / 2, -d / 2],
            p1: [-w / 2, d / 2]
          },
          {
            id: 'e',
            box: [WALL_T, d, w / 2 + WALL_T / 2, 0],
            p0: [w / 2, -d / 2],
            p1: [w / 2, d / 2]
          }
        ];
        for (const rw of rectWalls) {
          if (annexDoors.some((door) => door.wall === rw.id)) {
            addFlatWall(rw.p0[0], rw.p0[1], rw.p1[0], rw.p1[1], rw.id);
          } else {
            addBox(rw.box[0], rw.box[1], rw.box[2], rw.box[3]);
          }
        }
      }
    }
  }

  private buildCircleWall(rv: ResolvedVenue, wallMat: THREE.MeshStandardMaterial): void {
    const P = Math.PI * 2;
    const blocked: Array<[number, number]> = [];
    for (const door of rv.doors) {
      const dp = getDoorPlacement(rv, door);
      if (!dp.isCircle) continue;
      const halfArc = dp.width / 2 / Math.max(0.001, rv.radius);
      const theta = dp.theta ?? 0;
      const a0 = theta - halfArc;
      const b0 = theta + halfArc;
      const len = b0 - a0;
      if (len >= P - 1e-6) return;
      const a = ((a0 % P) + P) % P;
      const b = a + len;
      if (b > P) {
        blocked.push([a, P]);
        blocked.push([0, b - P]);
      } else {
        blocked.push([a, b]);
      }
    }
    blocked.sort((x, y) => x[0] - y[0]);
    const merged: Array<[number, number]> = [];
    for (const [a, b] of blocked) {
      const last = merged[merged.length - 1];
      if (last && a <= last[1] + 1e-6) last[1] = Math.max(last[1], b);
      else merged.push([a, b]);
    }

    const free: Array<[number, number]> = [];
    if (merged.length === 0) {
      free.push([0, P]);
    } else {
      let cursor = 0;
      for (const [a, b] of merged) {
        if (a - cursor > 1e-4) free.push([cursor, a]);
        cursor = Math.max(cursor, b);
      }
      if (P - cursor > 1e-4) free.push([cursor, P]);
      if (
        free.length >= 2 &&
        free[0][0] <= 1e-6 &&
        free[free.length - 1][1] >= P - 1e-6
      ) {
        const first = free.shift()!;
        const last = free.pop()!;
        free.push([last[0], first[1] + P]);
      }
    }

    const innerR = rv.radius;
    const outerR = rv.radius + WALL_T;
    const H = rv.wallHeight;

    for (const [a0, b0] of free) {
      const len = b0 - a0;
      if (len < 0.002) continue;
      const samples = Math.max(8, Math.min(180, Math.ceil(len * Math.max(8, rv.radius * 1.2))));
      const shape = new THREE.Shape();
      for (let i = 0; i <= samples; i++) {
        const th = a0 + (len * i) / samples;
        const x = outerR * Math.sin(th);
        const y = outerR * Math.cos(th);
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      for (let i = samples; i >= 0; i--) {
        const th = a0 + (len * i) / samples;
        shape.lineTo(innerR * Math.sin(th), innerR * Math.cos(th));
      }
      shape.closePath();

      const geo = this.geo(
        new THREE.ExtrudeGeometry(shape, { depth: H, bevelEnabled: false, curveSegments: 1 })
      );
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, wallMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
  }

  // ── Entrée designée (Cadre / Portique / Arche / Tours / SVG) ──

  private buildDoorDesign(
    group: THREE.Group,
    sCenter: number,
    dp: DoorPlacement,
    rv: ResolvedVenue,
    door: DoorSpec
  ): void {
    const width = dp.width;
    const height = dp.height;
    const hw = width / 2;

    if (door.design === 'svg') {
      try {
        this.buildSvgDoor(group, sCenter, dp, door);
      } catch (err) {
        console.warn('[Mockz Espace] Portail SVG ignoré :', err);
      }
      return;
    }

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
    const logoAssetId = door.signAssetId ?? null;

    // Enseigne : deux faces planes (intérieur + extérieur) pour un texte lisible des deux côtés.
    // Logo/image prioritaire sur le texte ; sinon texte avec couleur choisie.
    const addSignFaces = (
      w: number,
      h: number,
      x: number,
      y: number,
      zCenter: number,
      boxDepth: number
    ) => {
      let signTex: THREE.Texture | null = null;
      if (logoAssetId) signTex = getLogoSignTexture(logoAssetId, brandColor);
      if (!signTex && signText) signTex = getSignTexture(signText, brandColor, door.textColor);
      if (!signTex) return;
      const signMat = this.mat(
        new THREE.MeshStandardMaterial({
          map: signTex,
          roughness: 0.5,
          metalness: 0.05
        })
      );
      const signGeo = this.geo(new THREE.PlaneGeometry(w, h));
      const inner = new THREE.Mesh(signGeo, signMat);
      inner.position.set(x, y, zCenter + boxDepth / 2 + 0.003);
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

      if (signText || logoAssetId) {
        const plaqueY = height + 0.18;
        addBox(width + 0.16, 0.34, 0.09, sCenter, plaqueY, zLocal + 0.06, brand);
        addSignFaces(width, 0.24, sCenter, plaqueY, zLocal + 0.06, 0.09);
      }
      return;
    }

    // tower — deux tours brandées + bandeau d'enseigne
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

  /**
   * Portail vectoriel : le SVG importé (Illustrator) est extrudé en volume.
   * Les formes pleines deviennent de la matière, chaque couleur de remplissage
   * est conservée ; le SVG est mis à l'échelle sur `door.svgHeight`.
   */
  private buildSvgDoor(
    group: THREE.Group,
    sCenter: number,
    dp: DoorPlacement,
    door: DoorSpec
  ): void {
    const dataUrl = door.svgAssetId ? this.assetData[door.svgAssetId] : undefined;
    if (!dataUrl) return;
    const svgText = decodeSvgDataUrl(dataUrl);
    if (!svgText) return;

    let parsed: ReturnType<SVGLoader['parse']>;
    try {
      parsed = new SVGLoader().parse(svgText);
    } catch {
      return;
    }

    const brandColor = new THREE.Color(door.color || '#ffc300');
    const byColor = new Map<string, THREE.Shape[]>();
    for (const path of parsed.paths) {
      const style = path.userData?.style as
        | { fill?: string; fillOpacity?: number }
        | undefined;
      const fill = style?.fill;
      if (!fill || fill === 'none') continue;
      let shapes: THREE.Shape[] = [];
      try {
        shapes = SVGLoader.createShapes(path);
      } catch {
        shapes = [];
      }
      if (!shapes.length) continue;
      const key = fill.startsWith('url(') ? '#fallback' : fill;
      const existing = byColor.get(key) ?? [];
      existing.push(...shapes);
      byColor.set(key, existing);
    }
    if (byColor.size === 0) return;

    const depth = 0.18;
    const zLocal = -WALL_T / 2 + 0.03;
    const targetHeight = THREE.MathUtils.clamp(door.svgHeight ?? dp.height + 0.5, 1.6, 5);

    const built: Array<{ geo: THREE.ExtrudeGeometry; color: string }> = [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [colorKey, shapes] of byColor) {
      const geo = new THREE.ExtrudeGeometry(shapes, {
        depth,
        bevelEnabled: false,
        curveSegments: 6
      });
      built.push({ geo, color: colorKey });
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (!bb) continue;
      minX = Math.min(minX, bb.min.x);
      maxX = Math.max(maxX, bb.max.x);
      minY = Math.min(minY, bb.min.y);
      maxY = Math.max(maxY, bb.max.y);
    }
    const srcH = Math.max(0.001, maxY - minY);
    const scale = targetHeight / srcH;
    const centerX = ((minX + maxX) / 2) * scale;

    for (let layer = 0; layer < built.length; layer++) {
      const { geo, color } = built[layer];
      // Rotation X π : redresse le repère SVG (Y vers le bas) sans retourner les faces.
      // Toutes les couches partagent le même repère (pas de recentrage par couleur) et
      // sont légèrement décalées en profondeur (ordre de superposition du SVG).
      geo.rotateX(Math.PI);
      geo.scale(scale, scale, 1);
      geo.translate(
        sCenter - centerX,
        maxY * scale,
        zLocal + depth / 2 - layer * 0.003
      );
      this.geometries.push(geo);

      let c = brandColor;
      if (color !== '#fallback') {
        try {
          const parsedColor = new THREE.Color(color);
          if (
            Number.isFinite(parsedColor.r) &&
            Number.isFinite(parsedColor.g) &&
            Number.isFinite(parsedColor.b)
          ) {
            c = parsedColor;
          }
        } catch {
          /* couleur non gérée : couleur de marque */
        }
      }
      const mat = this.mat(
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.08 })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  // ── Panneaux (double-face) ────────────────────────────────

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
        // Piliers calculés depuis les faces des panneaux voisins : centrés
        // sur la jointure, dans l'épaisseur (profondeur) des panneaux, et
        // limités à la hauteur du plus petit des deux panneaux.
        for (const p of getPillarPlacements(rv, run)) {
          const pillar = new THREE.Mesh(
            this.geo(new THREE.BoxGeometry(p.width, p.height, p.depth)),
            pillarMat
          );
          pillar.position.set(p.x, p.height / 2, p.z);
          pillar.rotation.y = p.rotationY;
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          runsGroup.add(pillar);
        }
      }

      for (const placedPanel of placed) {
        this.buildPanel(
          run,
          placedPanel,
          placedPanel.index + 1,
          placedPanel.panel.id === selectedPanelId,
          runsGroup
        );
      }
    }
  }

  private buildPanel(
    run: PanelRun,
    placed: PlacedPanel,
    number: number,
    selected: boolean,
    parent: THREE.Group,
    opts?: { entity?: SceneEntity; register?: boolean }
  ): THREE.Group {
    const panel = placed.panel;
    const spec = PANEL_MATERIALS[panel.material];
    const depth = run.depth;
    const entity: SceneEntity = opts?.entity ?? { type: 'panel', id: panel.id };
    const shape: PanelShapeKind = panel.shape ?? 'flat';

    const group = new THREE.Group();
    group.position.set(placed.x, placed.y, placed.z);
    group.rotation.y = placed.rotationY;
    group.userData.entity = entity;
    if (opts?.register !== false) {
      this.panelGroups.set(panel.id, {
        group,
        width: panel.width,
        height: panel.height,
        depth
      });
    }

    const innerVisual = panel.visual && panel.visual.assetId ? panel.visual : null;
    const outerVisual = panel.outerVisual && panel.outerVisual.assetId ? panel.outerVisual : null;
    const innerCut = !!innerVisual && innerVisual.alphaMode === 'cutout';
    const outerCut = !!outerVisual && outerVisual.alphaMode === 'cutout';
    // Une face en découpe remplace le corps : le panneau devient une silhouette découpée
    const hasBody = !innerCut && !outerCut;

    const bodyMat = hasBody
      ? this.mat(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(spec.baseColor),
            roughness: spec.roughness,
            metalness: spec.metalness
          })
        )
      : null;

    /** Matériau texturé d'une face (ou null si le visuel n'est pas encore chargé). */
    const makeFaceMaterial = (
      visual: PanelVisual | null
    ): { mat: THREE.MeshStandardMaterial; isCutout: boolean } | null => {
      if (!visual || !visual.assetId || !getCachedImage(visual.assetId)) return null;
      const tex = getPanelFrontTexture({
        assetId: visual.assetId,
        panelWidth: panel.width,
        panelHeight: panel.height,
        fit: visual.fit,
        alphaMode: visual.alphaMode,
        baseColor: spec.baseColor
      });
      if (!tex) return null;
      const isCutout = visual.alphaMode === 'cutout';
      const mat = this.mat(
        new THREE.MeshStandardMaterial({
          map: tex,
          transparent: isCutout,
          alphaTest: isCutout ? 0.02 : 0,
          roughness: spec.roughness,
          metalness: spec.metalness,
          side: isCutout ? THREE.DoubleSide : THREE.FrontSide,
          emissive: panel.material === 'backlit' ? new THREE.Color(0xffffff) : undefined,
          emissiveMap: panel.material === 'backlit' ? tex : null,
          emissiveIntensity: panel.material === 'backlit' ? 0.4 : 0
        })
      );
      return { mat, isCutout };
    };

    if (shape === 'flat') {
      // ── Panneau droit : boîte + faces texturées + bords ──────
      if (bodyMat) {
        const body = new THREE.Mesh(
          this.geo(new THREE.BoxGeometry(panel.width, panel.height, depth)),
          bodyMat
        );
        body.castShadow = true;
        body.receiveShadow = true;
        body.userData.entity = entity;
        group.add(body);
      }

      const addFace = (visual: PanelVisual | null, face: 'inner' | 'outer') => {
        const fm = makeFaceMaterial(visual);
        if (!fm) return;
        const mesh = new THREE.Mesh(
          this.geo(new THREE.PlaneGeometry(panel.width, panel.height)),
          fm.mat
        );
        const z = depth / 2 + 0.002;
        if (face === 'inner') {
          mesh.position.set(0, 0, z);
        } else {
          mesh.position.set(0, 0, -z);
          mesh.rotation.y = Math.PI;
        }
        mesh.castShadow = false;
        mesh.receiveShadow = !fm.isCutout;
        mesh.userData.entity = entity;
        mesh.userData.face = face;
        group.add(mesh);
      };

      addFace(innerVisual, 'inner');
      addFace(outerVisual, 'outer');

      // Numéro du panneau (1, 2, 3…) sur les deux faces — repère visuel de l'éditeur
      if (this.showPanelNumbers && number > 0) {
        this.addPanelNumberBadge(group, panel, number, depth, 'flat');
      }

      // Bords (alu / bois) : cadre périphérique visible des deux faces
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
        const barDepth = Math.max(depth, 0.05) + 0.02;
        const addTrim = (w: number, h: number, x: number, y: number) => {
          const mesh = new THREE.Mesh(
            this.geo(new THREE.BoxGeometry(w, h, barDepth)),
            trimMat
          );
          mesh.position.set(x, y, 0);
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
    } else {
      // ── Panneau plié : zigzag, courbe, vague ou pli ──────────
      // Le profil est découpé en segments droits ; chaque segment porte son
      // corps (avec épaisseur) et ses faces texturées avec les bons UV pour
      // que le visuel reste continu d'un pli à l'autre.
      const pts = panelProfile(shape, panel.width);
      const innerFaceMat = innerVisual ? makeFaceMaterial(innerVisual) : null;
      const outerFaceMat = outerVisual ? makeFaceMaterial(outerVisual) : null;
      const faceOffset = depth / 2 + 0.002;

      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 1e-4) continue;
        const cx = (a.x + b.x) / 2;
        const cz = (a.z + b.z) / 2;
        const ry = -Math.atan2(dz, dx);

        if (bodyMat) {
          const body = new THREE.Mesh(
            this.geo(new THREE.BoxGeometry(len, panel.height, depth)),
            bodyMat
          );
          body.position.set(cx, 0, cz);
          body.rotation.y = ry;
          body.castShadow = true;
          body.receiveShadow = true;
          body.userData.entity = entity;
          group.add(body);
        }

        const placeFace = (
          fm: { mat: THREE.MeshStandardMaterial; isCutout: boolean } | null,
          face: 'inner' | 'outer'
        ) => {
          if (!fm) return;
          const geo = new THREE.PlaneGeometry(len, panel.height);
          const uv = geo.attributes.uv as THREE.BufferAttribute;
          for (let j = 0; j < uv.count; j += 1) {
            const ou = uv.getX(j);
            // Face intérieure : u croît de a vers b ; face extérieure (plane
            // tournée de π) : u décroît pour que le visuel ne soit pas miroir.
            const nu =
              face === 'inner' ? a.u + (b.u - a.u) * ou : b.u + (a.u - b.u) * ou;
            uv.setX(j, nu);
          }
          uv.needsUpdate = true;
          const mesh = new THREE.Mesh(this.geo(geo), fm.mat);
          const nx = Math.sin(ry);
          const nz = Math.cos(ry);
          const sgn = face === 'inner' ? 1 : -1;
          mesh.position.set(
            cx + nx * faceOffset * sgn,
            0,
            cz + nz * faceOffset * sgn
          );
          mesh.rotation.y = face === 'inner' ? ry : ry + Math.PI;
          mesh.castShadow = false;
          mesh.receiveShadow = !fm.isCutout;
          mesh.userData.entity = entity;
          mesh.userData.face = face;
          group.add(mesh);
        };

        placeFace(innerFaceMat, 'inner');
        placeFace(outerFaceMat, 'outer');
      }

      if (this.showPanelNumbers && number > 0) {
        this.addPanelNumberBadge(group, panel, number, depth, shape);
      }

      if (selected) {
        const ext = panelProfileExtent(shape, panel.width);
        const outlineMat = this.mat(new THREE.LineBasicMaterial({ color: 0xffc300 }));
        const outDepth = Math.max(depth, 0.06) + (ext.maxZ - ext.minZ) + 0.05;
        const boxGeo = this.geo(
          new THREE.BoxGeometry(panel.width + 0.05, panel.height + 0.05, outDepth)
        );
        const edgeGeo = new THREE.EdgesGeometry(boxGeo);
        this.geometries.push(edgeGeo);
        const outline = new THREE.LineSegments(edgeGeo, outlineMat);
        outline.position.z = (ext.maxZ + ext.minZ) / 2;
        outline.renderOrder = 2;
        group.add(outline);
      }
    }

    parent.add(group);
    return group;
  }

  // ── Panneaux libres, mobilier & figuration ─────────────────

  private buildFreePanels(freePanels: FreePanelItem[], selectedIds: Set<string>): void {
    const group = new THREE.Group();
    this.root.add(group);
    for (const fp of freePanels) {
      const panel: Panel = {
        id: fp.id,
        width: fp.width,
        height: fp.height,
        material: fp.material,
        trim: fp.trim,
        shape: fp.shape ?? 'flat',
        visual: fp.visual,
        outerVisual: fp.outerVisual ?? null,
        label: fp.label
      };
      const placed: PlacedPanel = {
        panel,
        wall: 'n',
        index: 0,
        spanIndex: 0,
        s: fp.width / 2,
        sStart: 0,
        sEnd: fp.width,
        width: fp.width,
        height: fp.height,
        x: fp.x,
        y: fp.height / 2 + Math.max(0, fp.elevation ?? 0),
        z: fp.z,
        rotationY: fp.rotation,
        overflow: false
      };
      const run: PanelRun = {
        wall: 'n',
        margin: 0,
        height: fp.height,
        depth: fp.depth,
        pillar: false,
        pillarWidth: 0.08,
        gap: 0,
        panels: [panel]
      };
      this.buildPanel(run, placed, 0, selectedIds.has(fp.id), group, {
        entity: { type: 'freePanel', id: fp.id },
        register: false
      });
    }
  }

  private buildFurnitureItems(items: FurnitureItem[], selectedIds: Set<string>): void {
    const group = new THREE.Group();
    this.root.add(group);
    for (const item of items) {
      const g = buildFurniture(item, {
        geo: <T extends THREE.BufferGeometry>(x: T) => this.geo(x),
        mat: <T extends THREE.Material>(m: T) => this.mat(m),
        assetData: this.assetData
      });
      group.add(g);
      if (selectedIds.has(item.id)) {
        const chairMargin = item.kind === 'table' && (item.chairs ?? 0) > 0 ? 0.6 : 0;
        this.addEntityOutline(
          g,
          item.width + chairMargin,
          item.height,
          item.depth + chairMargin,
          item.height / 2
        );
      }
    }
  }

  private addEntityOutline(
    group: THREE.Group,
    width: number,
    height: number,
    depth: number,
    centerY: number
  ): void {
    const outlineMat = this.mat(new THREE.LineBasicMaterial({ color: 0xffc300 }));
    const boxGeo = this.geo(new THREE.BoxGeometry(width + 0.08, height + 0.08, depth + 0.08));
    const edgeGeo = new THREE.EdgesGeometry(boxGeo);
    this.geometries.push(edgeGeo);
    const outline = new THREE.LineSegments(edgeGeo, outlineMat);
    outline.position.y = centerY;
    outline.renderOrder = 2;
    // Un contour ne doit jamais intercepter les clics de sélection.
    outline.raycast = () => undefined;
    group.add(outline);
  }

  /** Petit badge numéroté (or sur fond sombre) posé sur les faces du panneau. */
  private addPanelNumberBadge(
    group: THREE.Group,
    panel: Panel,
    number: number,
    depth: number,
    shape: PanelShapeKind = 'flat'
  ): void {
    const tex = getPanelNumberTexture(number);
    const size = Math.max(0.11, Math.min(0.24, Math.min(panel.width, panel.height) * 0.18));
    const margin = Math.max(0.03, size * 0.26);
    const mat = this.mat(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        toneMapped: false
      })
    );
    const geo = this.geo(new THREE.PlaneGeometry(size, size));
    const entity = { type: 'panel' as const, id: panel.id };
    const zOff = depth / 2 + 0.014;
    const place = (face: 'inner' | 'outer') => {
      const targetX =
        face === 'inner'
          ? -panel.width / 2 + margin + size / 2
          : panel.width / 2 - margin - size / 2;
      const u = (targetX + panel.width / 2) / Math.max(0.001, panel.width);
      const surf =
        shape === 'flat'
          ? { x: targetX, z: 0, angle: 0, nx: 0, nz: 1 }
          : panelSurfaceAt(shape, panel.width, u);
      const sgn = face === 'inner' ? 1 : -1;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 5;
      mesh.position.set(
        surf.x + surf.nx * zOff * sgn,
        panel.height / 2 - margin - size / 2,
        surf.z + surf.nz * zOff * sgn
      );
      mesh.rotation.y = face === 'inner' ? surf.angle : surf.angle + Math.PI;
      mesh.userData.entity = entity;
      mesh.userData.face = face;
      // Le badge est purement décoratif : il ne doit pas intercepter les clics
      mesh.raycast = () => {};
      group.add(mesh);
      this.panelBadgeNodes.push(mesh);
    };
    place('inner');
    place('outer');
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
    this.assetData = {};
    this.panelBadgeNodes = [];
    this.panelGroups.clear();
    this.commentPinsGroup = null;
    for (const mat of this.pinMaterials) mat.dispose();
    this.pinMaterials = [];
  }
}
