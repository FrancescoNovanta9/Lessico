// FSRS-5 con i parametri predefiniti, più passi brevi in stile Anki:
// "No" → circa 1 ora, "Con fatica" (in apprendimento) → in giornata.
export const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5, FACTOR = 19 / 81, H = 36e5, DAY = 864e5;
export const STEP_AGAIN = 1 * H, STEP_HARD = 5 * H;

const clampD = d => Math.min(10, Math.max(1, d));
const clampS = s => Math.min(36500, Math.max(0.01, s));
const D0 = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
export const R = (t, s) => Math.pow(1 + FACTOR * t / s, DECAY);
const ivl = (s, r) => s / FACTOR * (Math.pow(r, 1 / DECAY) - 1);
const nextD = (d, g) => { const d1 = d - W[6] * (g - 3) * (10 - d) / 9; return clampD(W[7] * D0(4) + (1 - W[7]) * d1); };
const sRecall = (d, s, r, g) => s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1)
  * (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1));
const sForget = (d, s, r) => Math.min(s, W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));
const sShort = (s, g) => s * Math.exp(W[17] * (g - 3 + W[18]));

export function newCard(now) { return { st: 'new', s: 0, d: 0, last: 0, due: now, ivl: 0, reps: 0, lapses: 0 }; }
const dayStart = (t, add) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).getTime(); };

function step(card, g, now) {
  const c = { ...card }, elapsed = c.last ? Math.max(0, (now - c.last) / DAY) : 0;
  if (c.st === 'new') { c.d = D0(g); c.s = W[g - 1]; }
  else if (elapsed < 1) { c.s = sShort(c.s, g); c.d = nextD(c.d, g); }
  else {
    const r = R(elapsed, c.s);
    c.s = g === 1 ? sForget(c.d, c.s, r) : sRecall(c.d, c.s, r, g);
    c.d = nextD(c.d, g);
  }
  c.s = clampS(c.s); c.last = now; c.reps++;
  return c;
}

// Restituisce i quattro esiti possibili (No, Con fatica, Bene, Facile).
export function outcomes(card, now, retention = 0.9, maxDays = 36500) {
  const wasReview = card.st === 'review';
  const res = [1, 2, 3, 4].map(g => step(card, g, now));
  const days = res.map(c => Math.min(maxDays, Math.max(1, Math.round(ivl(c.s, retention)))));
  // ordine coerente degli intervalli
  if (wasReview) { days[1] = Math.min(days[1], days[2]); days[2] = Math.max(days[2], days[1] + 1); }
  days[3] = Math.max(days[3], days[2] + 1);
  for (let i = 1; i < 4; i++) days[i] = Math.min(maxDays, days[i]);
  return res.map((c, i) => {
    const g = i + 1;
    if (g === 1) {
      c.st = (wasReview || card.st === 'relearning') ? 'relearning' : 'learning';
      if (wasReview) c.lapses++;
      c.due = now + STEP_AGAIN; c.ivl = 0;
    } else if (g === 2 && !wasReview) {
      c.st = card.st === 'relearning' ? 'relearning' : 'learning';
      c.due = now + STEP_HARD; c.ivl = 0;
    } else {
      c.st = 'review'; c.ivl = days[i]; c.due = dayStart(now, days[i]);
    }
    return c;
  });
}

export function fmtDelta(card, now) {
  const ms = card.due - now;
  if (card.ivl === 0) { const h = Math.round(ms / H); return h <= 1 ? '1 h' : h + ' h'; }
  const d = card.ivl;
  if (d < 30) return d + ' g';
  if (d < 365) return (Math.round(d / 3) / 10).toString().replace('.', ',') + ' mesi';
  return (Math.round(d / 36.5) / 10).toString().replace('.', ',') + ' anni';
}
