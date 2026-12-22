import * as THREE from 'three';
import { VenueSpec } from '../types';
import {
  getDoorPlacement,
  getWallFrame,
  isInsideRoom,
  resolveVenue,
  ResolvedVenue
} from '../geometry/room';
import { createConcreteTexture, createOakTexture } from './materials';

// ─────────────────────────────────────────────────────────────
//  RoomModel — construit la pièce 3D (sol, murs, porte) à partir
//  de VenueSpec. Aucun état React, aucun renderer : testable et
//  réutilisable par le studio comme par la vue client.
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

interface DoorMaterials {
  frame: THREE.MeshStandardMaterial;
  leaf: THREE.MeshStandardMaterial;
  handle: THREE.MeshStandardMaterial;
}

export class RoomModel {
  public readonly root = new THREE.Group();

  /** Plus grande dimension de la pièce (m) — utilisée pour caler lumières/ombres. */
  public maxDim = 6;

  private rv: ResolvedVenue | null = null;
  private wallRecords: WallRecord[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private floorTexCache: Partial<Record<'concrete' | 'oak', THREE.CanvasTexture>> = {};

  build(venue: VenueSpec): void {
    this.clear();
    const rv = resolveVenue(venue);
    this.rv = rv;
    this.maxDim = Math.max(rv.width, rv.depth, rv.wallHeight);

    this.buildFloor(rv);
    const doorMats = this.createDoorMaterials();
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
      g.position.set(
        rv.radius * Math.sin(th),
        0,
        -rv.radius * Math.cos(th)
      );
      g.rotation.y = -th;
      this.addDoorAssembly(g, 0, dp.width, dp.height, doorMats);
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
          const mesh = new THREE.Mesh(
            this.geo(new THREE.BoxGeometry(w, h, WALL_T)),
            mat
          );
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
          this.addDoorAssembly(group, dp.center, dp.width, dp.height, doorMats);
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
  }

  /**
   * Coupe automatique : quand la caméra sort de la pièce, les murs qui la
   * séparent de l'intérieur deviennent translucides (effet maquette).
   */
  update(delta: number, cameraPosition: THREE.Vector3): void {
    if (!this.rv) return;
    const outside = !isInsideRoom(this.rv, cameraPosition.x, cameraPosition.z, -0.06);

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
  }

  dispose(): void {
    this.clear();
    Object.values(this.floorTexCache).forEach((tex) => tex?.dispose());
    this.floorTexCache = {};
  }

  // ── Construction ──────────────────────────────────────────

  private buildFloor(rv: ResolvedVenue): void {
    let floorTex = this.floorTexCache[rv.floor];
    if (!floorTex) {
      floorTex = rv.floor === 'oak' ? createOakTexture() : createConcreteTexture();
      this.floorTexCache[rv.floor] = floorTex;
    }
    floorTex.repeat.set(
      Math.max(1, (rv.width + 0.2) / 2.6),
      Math.max(1, (rv.depth + 0.2) / 2.6)
    );

    const floorMat = this.mat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        color: 0xeae4d8,
        roughness: rv.floor === 'oak' ? 0.72 : 0.9,
        metalness: 0.02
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

    // Sol de studio (fond sombre) qui reçoit l'ombre portée
    const groundMat = this.mat(
      new THREE.MeshStandardMaterial({
        color: 0x17120c,
        roughness: 1,
        metalness: 0
      })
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

  private createDoorMaterials(): DoorMaterials {
    return {
      frame: this.mat(
        new THREE.MeshStandardMaterial({
          color: 0x2c2318,
          roughness: 0.42,
          metalness: 0.55
        })
      ),
      leaf: this.mat(
        new THREE.MeshStandardMaterial({
          color: 0x5f452c,
          roughness: 0.55,
          metalness: 0.04
        })
      ),
      handle: this.mat(
        new THREE.MeshStandardMaterial({
          color: 0xcfa53a,
          roughness: 0.25,
          metalness: 0.85
        })
      )
    };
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

    // Mur découpé en segments : la coupe automatique n'efface que la moitié
    // du mur située entre la caméra et l'intérieur (effet maquette propre).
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
        new THREE.ExtrudeGeometry(shape, {
          depth: H,
          bevelEnabled: false,
          curveSegments: 1
        })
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

  private addDoorAssembly(
    group: THREE.Group,
    sCenter: number,
    width: number,
    height: number,
    mats: DoorMaterials
  ): void {
    const frameDepth = WALL_T + 0.09;
    const zCenter = -WALL_T / 2 + 0.01;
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

    // Montants + linteau (cadre bronze)
    addBox(jambW, height, frameDepth, sCenter - width / 2 - jambW / 2 + 0.015, height / 2, zCenter, mats.frame);
    addBox(jambW, height, frameDepth, sCenter + width / 2 + jambW / 2 - 0.015, height / 2, zCenter, mats.frame);
    addBox(width + jambW, 0.07, frameDepth, sCenter, height + 0.035, zCenter, mats.frame);

    // Battant ouvert vers l'extérieur (pivot côté gauche)
    const leafW = Math.max(0.3, width - 0.1);
    const leafH = Math.max(1.4, height - 0.06);
    const pivot = new THREE.Group();
    pivot.position.set(sCenter - width / 2 + 0.05, 0, -WALL_T * 0.28);
    pivot.rotation.y = 1.78;

    const leaf = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(leafW, leafH, 0.045)),
      mats.leaf
    );
    leaf.position.set(leafW / 2, leafH / 2, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    const handle = new THREE.Mesh(
      this.geo(new THREE.BoxGeometry(0.11, 0.028, 0.05)),
      mats.handle
    );
    handle.position.set(leafW - 0.14, Math.min(1.02, leafH * 0.5), 0.05);
    handle.castShadow = true;
    pivot.add(handle);

    group.add(pivot);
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
    this.rv = null;
  }
}
