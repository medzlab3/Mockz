import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  evaluateTourPoseAt,
  evaluateTourTimeline,
  TourPlayerData
} from '../geometry/tourMath';

// ─────────────────────────────────────────────────────────────
//  Lecteur du parcours POV — caméra le long du chemin lissé,
//  pauses aux points, regard interpolé, FOV 62°.
// ─────────────────────────────────────────────────────────────

export interface TourLiveState {
  playing: boolean;
  phase: 'dwell' | 'travel' | 'done';
  waypointIndex: number;
  total: number;
  label: string;
  /** Progression dans l'étape courante (0..1) */
  progress: number;
  /** Progression globale (0..1) */
  overall: number;
  distance: number;
}

export type TourStateListener = (state: TourLiveState | null) => void;

const TOUR_FOV = 62;

export class TourController {
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private data: TourPlayerData;
  private onState: TourStateListener;

  private active = false;
  private playing = false;
  private time = 0;
  private lastKey = '';

  private savedPos = new THREE.Vector3();
  private savedTarget = new THREE.Vector3();
  private savedFov = 45;
  private tmpTarget = new THREE.Vector3();

  private onVisibility = () => {
    if (this.active && this.playing && typeof document !== 'undefined' && document.hidden) {
      this.pause();
    }
  };

  constructor(
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    data: TourPlayerData,
    onState: TourStateListener
  ) {
    this.camera = camera;
    this.controls = controls;
    this.data = data;
    this.onState = onState;
  }

  isActive(): boolean {
    return this.active;
  }

  start(): void {
    if (this.active) return;
    this.savedPos.copy(this.camera.position);
    this.savedTarget.copy(this.controls.target);
    this.savedFov = this.camera.fov;
    this.camera.fov = this.data.fov ?? TOUR_FOV;
    this.camera.updateProjectionMatrix();
    this.controls.enabled = false;
    this.active = true;
    this.time = 0;
    this.playing = this.data.timeline.total > 0;
    this.lastKey = '';
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
    }
    this.apply();
    this.emit(true);
  }

  update(dtSec: number): void {
    if (!this.active) return;
    const dt = Math.max(0, Math.min(0.1, dtSec));
    if (this.playing) {
      const total = this.data.timeline.total;
      this.time += dt;
      if (this.time >= total) {
        this.time = Math.max(0, total);
        this.playing = false;
      }
    }
    this.apply();
    this.emit();
  }

  play(): void {
    if (!this.active) return;
    if (this.time >= this.data.timeline.total - 1e-6) this.time = 0;
    this.playing = this.data.timeline.total > 0;
    this.apply();
    this.emit(true);
  }

  pause(): void {
    if (!this.active) return;
    this.playing = false;
    this.emit(true);
  }

  toggle(): void {
    if (!this.active) return;
    if (this.playing) this.pause();
    else this.play();
  }

  replay(): void {
    if (!this.active) return;
    this.time = 0;
    this.playing = this.data.timeline.total > 0;
    this.apply();
    this.emit(true);
  }

  /** Passe au point suivant (met en pause sur ce point). */
  next(): void {
    if (!this.active) return;
    const n = this.data.waypointCount;
    const ev = evaluateTourTimeline(this.data.timeline, this.time);
    const target = Math.min(n - 1, ev.waypointIndex + 1);
    this.time = Math.min(this.data.timeline.total, this.data.timeline.arrivalTimes[target] ?? 0);
    this.playing = false;
    this.apply();
    this.emit(true);
  }

  /** Revient au point précédent (met en pause sur ce point). */
  prev(): void {
    if (!this.active) return;
    const ev = evaluateTourTimeline(this.data.timeline, this.time);
    const target =
      ev.phase === 'travel'
        ? Math.max(0, ev.waypointIndex)
        : Math.max(0, ev.waypointIndex - 1);
    this.time = this.data.timeline.arrivalTimes[target] ?? 0;
    this.playing = false;
    this.apply();
    this.emit(true);
  }

  /** Quitte le parcours : restaure la caméra d'édition et rend l'orbite. */
  exit(): void {
    if (!this.active) return;
    this.active = false;
    this.playing = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
    }
    this.camera.fov = this.savedFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.savedPos);
    this.controls.target.copy(this.savedTarget);
    this.controls.enabled = true;
    this.controls.update();
    this.onState(null);
  }

  dispose(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
    }
    this.active = false;
  }

  // ── Application caméra ────────────────────────────────────

  private apply(): void {
    const pose = evaluateTourPoseAt(this.data, this.time);
    this.camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    this.tmpTarget.set(pose.target[0], pose.target[1], pose.target[2]);
    this.camera.lookAt(this.tmpTarget);
    this.controls.target.copy(this.tmpTarget);
  }

  private emit(force = false): void {
    const ev = evaluateTourTimeline(this.data.timeline, this.time);
    const n = this.data.waypointCount;
    const idx = Math.max(0, Math.min(n - 1, ev.waypointIndex));
    const playing = this.playing && ev.phase !== 'done';
    const step = this.data.timeline.steps[ev.stepIndex];
    const label =
      ev.phase === 'travel' && step
        ? this.data.labels[step.to] ?? ''
        : this.data.labels[idx] ?? '';
    const key = `${playing}|${ev.phase}|${idx}|${Math.round(ev.progress * 120)}|${Math.round(ev.overall * 200)}`;
    if (!force && key === this.lastKey) return;
    this.lastKey = key;
    this.onState({
      playing,
      phase: ev.phase,
      waypointIndex: idx,
      total: n,
      label,
      progress: ev.progress,
      overall: ev.overall,
      distance: ev.distance
    });
  }
}
