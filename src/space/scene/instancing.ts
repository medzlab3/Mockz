import * as THREE from 'three';

export interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

/**
 * Regroupe plusieurs copies d'une même géométrie en un seul InstancedMesh :
 * un dessin (draw call) par matériau au lieu d'un par copie (pavés, graviers,
 * blocs…). Renvoie null si la liste est vide.
 */
export function makeInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  transforms: InstanceTransform[]
): THREE.InstancedMesh | null {
  if (transforms.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, transforms.length);
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  transforms.forEach((tr, i) => {
    euler.set(tr.rx ?? 0, tr.ry ?? 0, tr.rz ?? 0);
    quat.setFromEuler(euler);
    pos.set(tr.x, tr.y, tr.z);
    scale.set(tr.sx ?? 1, tr.sy ?? 1, tr.sz ?? 1);
    matrix.compose(pos, quat, scale);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}
