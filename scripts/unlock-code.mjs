// Génère un code d'activation Mockz (PRO ou pack) : ex. `npm run code:unlock -- PRO`.
const SECRET = 'mockz-atelier-montee-en-gamme';
const TARGETS = ['PRO', 'FOOD', 'STAGE', 'OUTDOOR', 'GREEN', 'DECOR', 'GAMES'];

function fnv(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function checksum(payload) {
  const a = fnv(`${payload}:${SECRET}`);
  const b = fnv(`${SECRET}:${payload}:2`);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  let x = a;
  let y = b;
  for (let i = 0; i < 4; i += 1) {
    out += alphabet[x % 32];
    x = Math.floor(x / 32) + y;
    y = Math.imul(y, 1103515245) >>> 0;
  }
  return out;
}

const target = (process.argv[2] || 'PRO').toUpperCase();
if (!TARGETS.includes(target)) {
  console.error(`Cible inconnue « ${target} ». Utilisez : ${TARGETS.join(', ')}`);
  process.exit(1);
}
console.log(`MZ-${target}-${checksum(target)}`);
