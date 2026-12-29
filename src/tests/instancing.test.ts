import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { makeInstanced } from '../space/scene/instancing';

describe('instancing (phase 7.1)', () => {
  it('regroupe N copies en un seul InstancedMesh', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial();
    const mesh = makeInstanced(geo, mat, [
      { x: 0, y: 0.5, z: 0 },
      { x: 2, y: 0.5, z: 0, sx: 2 },
      { x: 0, y: 0.5, z: 3, ry: Math.PI / 2 }
    ]);
    expect(mesh).not.toBeNull();
    expect(mesh!.count).toBe(3);
    const m = new THREE.Matrix4();
    mesh!.getMatrixAt(1, m);
    const pos = new THREE.Vector3().setFromMatrixPosition(m);
    expect(pos.x).toBeCloseTo(2, 5);
    const scale = new THREE.Vector3().setFromMatrixScale(m);
    expect(scale.x).toBeCloseTo(2, 5);
    expect(mesh!.castShadow).toBe(false);
    expect(mesh!.receiveShadow).toBe(true);
  });

  it('renvoie null pour une liste vide', () => {
    expect(makeInstanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), [])).toBeNull();
  });

  it('mesure l’économie de dessins pour 300 pavés', () => {
    const geo = new THREE.BoxGeometry(0.3, 0.05, 0.3);
    const matA = new THREE.MeshBasicMaterial();
    const matB = new THREE.MeshBasicMaterial();
    const transforms = Array.from({ length: 300 }, (_, i) => ({ x: (i % 20) * 0.4, y: 0, z: Math.floor(i / 20) * 0.4 }));
    const half = transforms.slice(0, 150);
    const rest = transforms.slice(150);
    const a = makeInstanced(geo, matA, half);
    const b = makeInstanced(geo, matB, rest);
    expect(a!.count + b!.count).toBe(300);
    // 300 maillages individuels → 2 lots instanciés
    expect((a!.count > 0 ? 1 : 0) + (b!.count > 0 ? 1 : 0)).toBe(2);
  });
});
