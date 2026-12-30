// Estimation de l'espace occupé par les données Mockz dans le navigateur.
type StorageLike = Pick<Storage, 'length' | 'key' | 'getItem'>;

export interface MockzStorageUsage {
  bytes: number;
  keys: number;
}

export function estimateMockzStorage(storage?: StorageLike | null): MockzStorageUsage {
  try {
    const st = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!st) return { bytes: 0, keys: 0 };
    let bytes = 0;
    let keys = 0;
    for (let i = 0; i < st.length; i += 1) {
      const key = st.key(i);
      if (!key || !key.startsWith('mockz')) continue;
      const value = st.getItem(key) ?? '';
      bytes += (key.length + value.length) * 2;
      keys += 1;
    }
    return { bytes, keys };
  } catch {
    return { bytes: 0, keys: 0 };
  }
}

export function formatStorageSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}
