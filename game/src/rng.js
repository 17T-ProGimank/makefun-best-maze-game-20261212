// Deterministic seeded randomness for TOPIARY.
// Every garden is grown from one 32-bit seed, so a seed typed into the URL
// (?seed=1234) always grows the exact same hedges, blooms and wasps. That
// makes screenshots reproducible and lets the Node self-test prove things
// about thousands of gardens without a browser.

/** Mix a list of integers into one well-spread 32-bit seed. */
export function mixSeed(...parts) {
  let h = 0x9e3779b9;
  for (const part of parts) {
    let x = (part | 0) ^ h;
    x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    h = (x ^ (x >>> 15)) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: tiny, fast, good enough for hedge-growing. */
export function makeRng(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** Integer in [0, n). */
    int: (n) => Math.floor(next() * n),
    /** Integer in [lo, hi] inclusive. */
    range: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
}

/** FNV-1a hash of a string, as 8 hex digits. Used to fingerprint gardens. */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
