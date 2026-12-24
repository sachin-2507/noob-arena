// What is remembered on this device: name, looks, settings and a few figures.
const KEY = 'stowaway-save';
const key = () => [...crypto.getRandomValues(new Uint8Array(9))].map((n) => (n % 36).toString(36)).join('');
const first = {
  name: '', look: null, key: '', view: 1, sens: 1, invert: false, vol: 0.8, voiceVol: 1, push: false, guide: true, names: true,
  bots: 11, cfg: null, told: false, rounds: 0, wins: 0, stowRounds: 0, stowWins: 0, jobs: 0, kills: 0,
}; // prettier-ignore
export const save = { ...first };
try {
  const old = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k of Object.keys(first)) if (typeof old[k] === typeof first[k] || (first[k] === null && old[k] && typeof old[k] === 'object')) save[k] = old[k]; // prettier-ignore
} catch {}
if (!/^[a-z0-9]{6,24}$/.test(save.key)) save.key = key();
let t = 0;
export function keep() {
  clearTimeout(t);
  t = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(save));
    } catch {}
  }, 150);
}
// Two tabs of one browser are two players: the second one gets a key of its own.
try {
  const mine =
    sessionStorage.getItem(KEY) || (sessionStorage.setItem(KEY, key()), sessionStorage.getItem(KEY));
  save.seat = mine;
} catch {
  save.seat = key();
}
