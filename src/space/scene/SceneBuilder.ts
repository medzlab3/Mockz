import * as THREE from 'three';
import { getSvgExtrusion } from './svgOpenwork';
import {
  Ambience,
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
  SafetyMarker,
  SpaceCommentPin,
  SpaceZone,
  VenueSpec,
  WallId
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
  getPanelNumberTexture
} from './textures';
import { decodeSvgDataUrl } from '../utils/svg';
import { buildFurniture } from './furniture';
import { makeFigureLod, buildLiteFigure } from './lod';
import { getExtrudedTextAssets } from './extrudedText';
import { appearancePose } from './appearance';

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
  /** Zones nommées : marquage coloré au sol. */
  zones?: SpaceZone[];
  /** Repères de sécurité : enseigne « Sortie » 3D au-dessus des issues. */
  safety?: SafetyMarker[];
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
  private groundMat: THREE.MeshStandardMaterial | null = null;
  private showPanelNumbers = true;
  private panelBadgeNodes: THREE.Object3D[] = [];
  private panelGroups = new Map<
    string,
    { group: THREE.Group; width: number; height: number; depth: number }
  >();
  /** Groupes des objets posés (mobilier, panneaux libres) — pour la pose à l'ajout. */
  private entityGroups = new Map<string, THREE.Group>();
  private appearances = new Map<
    string,
    { group: THREE.Group; basePos: THREE.Vector3; index: number; startedAt: number }
  >();
  private commentPinsGroup: THREE.Group | null = null;
  private pinMaterials: THREE.Material[] = [];
  /** Aides d'édition (contours de sélection) : jamais dans un export. */
  private editorOverlays: THREE.Object3D[] = [];
  private overlaysHidden = false;
  private numbersBeforeHide = true;
  /** Textes 3D recto/verso : n'afficher que la face tournée vers la caméra. */
  private textPairs: Array<{ front: THREE.Object3D; back: THREE.Object3D | null }> = [];

  registerTextPair(front: THREE.Object3D, back: THREE.Object3D | null): void {
    this.textPairs.push({ front, back });
  }

  /** Met à jour la face visible de chaque lettrage 3D selon la position caméra. */
  updateTextPairVisibility(camera: THREE.Camera): void {
    if (this.textPairs.length === 0) return;
    camera.updateMatrixWorld();
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const normal = new THREE.Vector3();
    const center = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (const pair of this.textPairs) {
      pair.front.updateWorldMatrix(true, false);
      normal.setFromMatrixColumn(pair.front.matrixWorld, 2).normalize();
      center.setFromMatrixPosition(pair.front.matrixWorld);
      dir.copy(camPos).sub(center);
      const frontSide = dir.dot(normal) >= 0;
      pair.front.visible = frontSide;
      if (pair.back) pair.back.visible = !frontSide;
    }
  }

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

    this.buildWallsAndDoors(rv, this.root, hidden);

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
    if (options.zones && options.zones.length > 0) {
      this.buildZoneMarks(options.zones);
    }
    if (options.safety && options.safety.length > 0) {
      this.buildSafetySigns(options.safety, rv);
    }
  }

  /** Marquage au sol des zones nommées (rectangle coloré translucide, orienté). */
  private buildZoneMarks(zones: SpaceZone[]): void {
    for (const zone of zones) {
      const w = Math.max(0.1, zone.width);
      const d = Math.max(0.1, zone.depth);
      const geo = new THREE.PlaneGeometry(w, d);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(zone.color || '#ffc300'),
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = zone.rotation ?? 0;
      mesh.position.set(zone.x, 0.014, zone.z);
      mesh.renderOrder = 1;
      this.geometries.push(geo);
      this.materials.push(mat);
      this.root.add(mesh);
    }
  }

  /** Enseigne « SORTIE » au-dessus des issues de secours repérées. */
  private buildSafetySigns(markers: SafetyMarker[], rv: ReturnType<typeof resolveVenue>): void {
    const exits = markers.filter((m) => m.kind === 'exit');
    if (exits.length === 0) return;
    const texture = makeExitSignTexture();
    const y = Math.max(1.7, rv.wallHeight - 0.36);
    for (const marker of exits) {
      const group = new THREE.Group();
      const w = 0.92;
      const h = 0.32;
      const plateGeo = new THREE.PlaneGeometry(w, h);
      const plateMat = texture
        ? new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
        : new THREE.MeshBasicMaterial({ color: 0x1f8a4c });
      const plate = new THREE.Mesh(plateGeo, plateMat);
      const backGeo = new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.04);
      const backMat = new THREE.MeshStandardMaterial({ color: 0x135c33, roughness: 0.7, metalness: 0.05 });
      const back = new THREE.Mesh(backGeo, backMat);
      back.position.z = -0.03;
      plate.position.z = 0.002;
      group.add(back);
      group.add(plate);
      group.position.set(marker.x, y, marker.z);
      const dist = Math.hypot(marker.x, marker.z);
      if (dist > 0.15) {
        group.lookAt(0, y, 0);
      }
      this.geometries.push(plateGeo, backGeo);
      this.materials.push(plateMat, backMat);
      this.root.add(group);
    }
  }

  /**
   * Démarre la pose des objets qui viennent d'être ajoutés (mobilier, panneaux
   * libres) : chaque groupe se pose depuis le haut avec un léger rebond.
   */
  playAppearance(ids: string[], now: number = performance.now()): void {
    let index = 0;
    for (const id of ids) {
      const group = this.entityGroups.get(id);
      if (!group) continue;
      const basePos = group.position.clone();
      this.appearances.set(id, { group, basePos, index, startedAt: now });
      const pose = appearancePose(0, index);
      group.scale.setScalar(pose.scale);
      group.position.y = basePos.y + pose.lift;
      index += 1;
    }
  }

  /** Avance les poses en cours ; vrai tant qu'une animation reste à jouer. */
  updateAppearance(now: number = performance.now()): boolean {
    if (this.appearances.size === 0) return false;
    let active = false;
    for (const [id, item] of this.appearances) {
      const pose = appearancePose(now - item.startedAt, item.index);
      if (pose.done) {
        item.group.scale.setScalar(1);
        item.group.position.copy(item.basePos);
        this.appearances.delete(id);
      } else {
        item.group.scale.setScalar(pose.scale);
        item.group.position.y = item.basePos.y + pose.lift;
        active = true;
      }
    }
    return active;
  }

  /** Masque/affiche les numéros de panneaux (ex. export PNG sans badges). */
  setPanelNumbersVisible(visible: boolean): void {
    this.showPanelNumbers = visible;
    for (const node of this.panelBadgeNodes) node.visible = visible;
  }

  /**
   * Masque toutes les aides d'édition avant un export (image ou vidéo) :
   * numéros de panneaux, contours de sélection et épingles de commentaires.
   * Le livrable client ne doit jamais montrer l'état de l'éditeur.
   */
  setEditorOverlaysVisible(visible: boolean): void {
    if (!visible && !this.overlaysHidden) this.numbersBeforeHide = this.showPanelNumbers;
    this.overlaysHidden = !visible;
    this.setPanelNumbersVisible(visible ? this.numbersBeforeHide : false);
    for (const node of this.editorOverlays) node.visible = visible;
    if (this.commentPinsGroup) this.commentPinsGroup.visible = visible;
  }

  private registerOverlay(node: THREE.Object3D): void {
    this.editorOverlays.push(node);
    if (this.overlaysHidden) node.visible = false;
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

  /** Centre et rayon de la boîte englobante d'un panneau (pour orbite / cadrage). */
  getPanelFocusInfo(panelId: string): { target: THREE.Vector3; radius: number } | null {
    const rec = this.panelGroups.get(panelId);
    if (!rec) return null;
    rec.group.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(rec.group);
    if (box.isEmpty()) return null;
    const target = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    return { target, radius: Math.max(0.35, size.length() / 2) };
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
    this.groundMat = null;
    }
    for (const mat of this.pinMaterials) mat.dispose();
    this.pinMaterials = [];
    if (!pins || pins.length === 0) return;

    const group = new THREE.Group();
    group.name = 'comment-pins';
    group.visible = !this.overlaysHidden;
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

  /** Teinte du sol extérieur selon l'ambiance (studio sombre, jour clair, nuit bleutée). */
  setAmbienceGround(ambience: Ambience): void {
    if (!this.groundMat) return;
    const tones: Record<Ambience, number> = {
      studio: 0x17120c,
      gallery: 0x14110e,
      night: 0x121a28,
      day: 0xa8a294
    };
    this.groundMat.color.setHex(tones[ambience] ?? 0x17120c);
    this.groundMat.roughness = ambience === 'day' ? 0.96 : 1;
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
    this.groundMat = groundMat;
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

      if (rv.wallHeight > 0.03) this.buildWallsAndDoors(rv, g, new Set<WallId>());
    }
  }

  /** Murs et entrées complets d’un espace (pièce principale ou annexe). */
  private buildWallsAndDoors(
    rv: ResolvedVenue,
    parent: THREE.Group,
    hidden: Set<WallId>
  ): void {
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
        this.buildCircleWall(rv, circleMat, parent);
      }
      for (const door of rv.doors) {
        const dp = getDoorPlacement(rv, door);
        const g = new THREE.Group();
        const th = dp.theta ?? 0;
        g.position.set(rv.radius * Math.sin(th), 0, -rv.radius * Math.cos(th));
        g.rotation.y = -th;
        this.buildDoorDesign(g, 0, dp, rv, door);
        parent.add(g);
      }
      return;
    }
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
      if (group.children.length > 0) parent.add(group);
    });
  }

  private buildCircleWall(
    rv: ResolvedVenue,
    wallMat: THREE.MeshStandardMaterial,
    parent: THREE.Group = this.root
  ): void {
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
      parent.add(mesh);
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

    // Enseigne : logo/image sur deux faces planes, ou lettrage texte
    // réellement extrudé en 3D sur les deux faces (verso lisible, non miroir).
    const addSignFaces = (
      w: number,
      h: number,
      x: number,
      y: number,
      zCenter: number,
      boxDepth: number
    ) => {
      if (logoAssetId) {
        const signTex = getLogoSignTexture(logoAssetId, brandColor);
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
        return;
      }
      if (!signText) return;
      const textColor = /^#[0-9a-fA-F]{6}$/.test(door.textColor)
        ? door.textColor
        : '#17130c';
      const assets = getExtrudedTextAssets(signText, {
        width: w * 0.9,
        height: h * 0.72,
        color: textColor
      });
      if (!assets) return;
      const inner = new THREE.Mesh(assets.geometry, assets.material);
      inner.position.set(x, y, zCenter + boxDepth / 2 + assets.depth / 2 + 0.003);
      inner.castShadow = true;
      inner.receiveShadow = true;
      group.add(inner);
      const outer = new THREE.Mesh(assets.geometry, assets.material);
      outer.position.set(x, y, zCenter - boxDepth / 2 - assets.depth / 2 - 0.003);
      outer.rotation.y = Math.PI;
      outer.castShadow = true;
      outer.receiveShadow = true;
      group.add(outer);
      this.registerTextPair(inner, outer);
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

    const extrusion = getSvgExtrusion(svgText);
    if (!extrusion || extrusion.layers.length === 0) return;

    const depth = 0.18;
    const zLocal = -WALL_T / 2 + 0.03;
    const targetHeight = THREE.MathUtils.clamp(door.svgHeight ?? dp.height + 0.5, 1.6, 5);
    const brandColor = new THREE.Color(door.color || '#ffc300');
    const built: Array<{ geo: THREE.ExtrudeGeometry; color: string | null }> = [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const layer of extrusion.layers) {
      let geo: THREE.ExtrudeGeometry;
      try {
        geo = new THREE.ExtrudeGeometry(layer.shapes, {
          depth,
          bevelEnabled: false,
          curveSegments: 6
        });
      } catch {
        continue;
      }
      built.push({ geo, color: layer.color });
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (!bb) continue;
      minX = Math.min(minX, bb.min.x);
      maxX = Math.max(maxX, bb.max.x);
      minY = Math.min(minY, bb.min.y);
      maxY = Math.max(maxY, bb.max.y);
    }
    if (!built.length) return;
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
      if (color) {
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
    const surfaceColor = panel.surfaceColor ?? spec.baseColor;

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
            color: new THREE.Color(surfaceColor),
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
        baseColor: surfaceColor,
        scale: visual.scale,
        offsetX: visual.offsetX,
        offsetY: visual.offsetY,
        rotation: visual.rotation
      });
      if (!tex) return null;
      const isCutout = visual.alphaMode === 'cutout';
      const backlit = panel.material === 'backlit';
      const mat = this.mat(
        new THREE.MeshStandardMaterial({
          map: tex,
          transparent: isCutout,
          alphaTest: isCutout ? 0.02 : 0,
          roughness: spec.roughness,
          metalness: spec.metalness,
          side: isCutout ? THREE.DoubleSide : THREE.FrontSide,
          // Ne jamais passer `emissive: undefined` : Three.js l'annonce en console.
          ...(backlit
            ? { emissive: new THREE.Color(0xffffff), emissiveMap: tex, emissiveIntensity: 0.4 }
            : {})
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
        outline.raycast = () => undefined;
        this.registerOverlay(outline);
        group.add(outline);
      }
    } else {
      // ── Panneau plié : zigzag, courbe, vague ou pli ──────────
      // Le profil est découpé en segments droits ; chaque segment porte son
      // corps (avec épaisseur) et ses faces texturées avec les bons UV pour
      // que le visuel reste continu d'un pli à l'autre.
      const pts = panelProfile(shape, panel.width, panel.shapeCount, panel.shapeStrength);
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
        const ext = panelProfileExtent(
          shape,
          panel.width,
          panel.shapeCount,
          panel.shapeStrength
        );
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
        outline.raycast = () => undefined;
        this.registerOverlay(outline);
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
        shapeCount: fp.shapeCount,
        shapeStrength: fp.shapeStrength,
        visual: fp.visual,
        outerVisual: fp.outerVisual ?? null,
        label: fp.label,
        surfaceColor: fp.surfaceColor ?? null,
        frameColor: fp.frameColor ?? null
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
      const placedGroup = this.buildPanel(run, placed, 0, selectedIds.has(fp.id), group, {
        entity: { type: 'freePanel', id: fp.id },
        register: false
      });
      this.entityGroups.set(fp.id, placedGroup);
    }
  }

  /** Silhouette allégée pour le LOD des figurants (matériaux et géométries enregistrés). */
  private buildLiteFigure(item: FurnitureItem): THREE.Group {
    const cache = new Map<string, THREE.Material>();
    const lite = buildLiteFigure({
      mat: (color, rough = 0.8) => {
        const key = `${color}:${rough}`;
        const hit = cache.get(key);
        if (hit) return hit;
        const m = this.mat(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(color),
            roughness: rough,
            metalness: 0
          })
        );
        cache.set(key, m);
        return m;
      },
      width: item.width,
      height: item.height,
      color: item.color,
      accent: item.accent
    });
    lite.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) this.geo(mesh.geometry as THREE.BufferGeometry);
    });
    lite.userData.entity = { type: 'furniture', id: item.id };
    return lite;
  }

  private buildFurnitureItems(items: FurnitureItem[], selectedIds: Set<string>): void {
    const group = new THREE.Group();
    this.root.add(group);
    for (const item of items) {
      const g = buildFurniture(item, {
        geo: <T extends THREE.BufferGeometry>(x: T) => this.geo(x),
        mat: <T extends THREE.Material>(m: T) => this.mat(m),
        assetData: this.assetData,
        registerTextPair: (front, back) => this.registerTextPair(front, back)
      });
      if (item.kind === 'figure') {
        // LOD des foules : complet de près, silhouette simplifiée à distance, masqué au loin.
        const lite = this.buildLiteFigure(item);
        g.position.set(0, 0, 0);
        g.rotation.y = 0;
        const lod = makeFigureLod(g, lite);
        lod.position.set(item.x, 0, item.z);
        lod.rotation.y = item.lookAt
          ? Math.atan2(item.lookAt.x - item.x, item.lookAt.z - item.z)
          : item.rotation;
        lod.userData.entity = { type: 'furniture', id: item.id };
        group.add(lod);
        this.entityGroups.set(item.id, lod as unknown as THREE.Group);
        if (selectedIds.has(item.id)) {
          this.addEntityOutline(lod as unknown as THREE.Group, item.width, item.height, item.depth, item.height / 2);
        }
        continue;
      }
      group.add(g);
      this.entityGroups.set(item.id, g);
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
    this.registerOverlay(outline);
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
          : panelSurfaceAt(shape, panel.width, u, panel.shapeCount, panel.shapeStrength);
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
    this.editorOverlays = [];
    this.panelGroups.clear();
    this.entityGroups.clear();
    this.appearances.clear();
    this.textPairs = [];
    this.commentPinsGroup = null;
    this.groundMat = null;
    for (const mat of this.pinMaterials) mat.dispose();
    this.pinMaterials = [];
  }
}

/** Texture de l'enseigne « SORTIE » (canvas 2D, ignorée hors navigateur). */
function makeExitSignTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 288;
    canvas.height = 100;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#1f8a4c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#f6fff9';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 42px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SORTIE', canvas.width / 2, canvas.height / 2 + 2);
    // Flèche vers la droite
    ctx.beginPath();
    ctx.moveTo(244, 50);
    ctx.lineTo(272, 50);
    ctx.lineTo(262, 38);
    ctx.moveTo(272, 50);
    ctx.lineTo(262, 62);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  } catch {
    return null;
  }
}
