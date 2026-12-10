// OJ Loom (Day 28): my four-shaft floor loom, and the Weather Scarf.
// Everything here is plain math (no three.js), so the loom is in the same place for everybody who visits:
// which pick I'm on only depends on the clock.
//
// How a loom works (a "jack" loom, the kind where shafts go UP):
//   - The WARP is the long threads, wound on the back beam, running to the front. Mine has 128 ends of cream wool.
//   - Every warp end goes through the eye of one HEDDLE, and every heddle hangs on one of four SHAFTS.
//     Which shaft each end is on is the THREADING. Mine is ROSEPATH: 1 2 3 4 1 4 3 2, over and over (Swedish, very old).
//   - Under the loom are TREADLES. Each treadle is tied to some of the shafts (the TIE-UP). Press a treadle and its
//     shafts go up, lifting their warp ends. That opening between the up ends and the down ends is the SHED.
//   - Throw the SHUTTLE through the shed: that leaves one weft thread, a PICK. Beat it into place with the BEATER.
//     Let go of the treadle. Press the next one. The order of treadles is the TREADLING.
//   - Threading x tie-up x treadling = the DRAWDOWN: the picture of the cloth. Wherever a warp end is up, you see the
//     warp color; wherever it's down, you see the weft. That's the whole trick. (Jacquard put it on punch cards in 1804,
//     Babbage borrowed the cards for his Analytical Engine, and Ada Lovelace said it "weaves algebraical patterns
//     just as the Jacquard-loom weaves flowers and leaves". So my loom is a grandparent of computers.)
//
// The Weather Scarf: one band a day, and the WEATHER picks the color (like a temperature blanket, but woven).
// The day's high decides the weft; snow adds white stripes and rain adds slate ones. The day of the week picks the
// treadling, all on the same rosepath threading. Every band starts with 6 picks of cream tabby, like a line in a diary.
// Seven bands = one scarf. On the seventh afternoon I cut it off, knot the fringe and hang it on a peg in the shed.
//
//   loomAt(date)   -> { stage, pick (0..PICKS-1 of today's band), phase, treadle, shuttle, beat, pause, band, scarf, ... }
//   bandFor(date)  -> { ymd, weekday, pattern, color, hi, snow, rain, picks: [{ t (treadle 1-6), c (hex) }] }
//   scarfFor(date) -> { no, start, days: [ymd...], bands: [...], done }
//   drawCloth(ctx, bands, opts) paints the drawdown (works in the browser and on any canvas-like thing)

import { weatherFor } from "./weather.js";
import { tempAt } from "./frost.js";

export const START = "2026-12-10";                 // the day I built it (the first Weather Scarf starts here)
export const ENDS = 128;
export const UNIT = [1, 2, 3, 4, 1, 4, 3, 2];      // rosepath
export const THREADING = Array.from({ length: ENDS }, (_, i) => UNIT[i % UNIT.length]);
// rising shed: treadle -> shafts that go up. 1-4 are the twill treadles, 5 and 6 are the two tabbies (plain weave).
export const TIEUP = { 1: [1, 2], 2: [2, 3], 3: [3, 4], 4: [4, 1], 5: [1, 3], 6: [2, 4] };
export const WARP = "#efe6d0";                      // undyed cream wool
export const DIVIDER = 6;                           // cream tabby picks at the start of each day's band
export const PICKS = 272;                           // picks in one day's band (two sittings of 136)
export const SIT = [[9 * 60, 136], [13 * 60, 136]];        // sittings: 9:00 and 1:00 (between the bells, the rockets and the balloon)
export const GROUP = 8, PICK_SECS = 4, GROUP_SECS = 128;   // I weave 8 picks in a burst (4 s each), then pause
export const SIT_SECS = SIT[0][1] / GROUP * GROUP_SECS;    // 2176 s, about 36 minutes
export const CUT_SECS = 20 * 60;                    // cutting off + knotting the fringe on the 7th day

// the day of the week picks the treadling (Sunday first, like Date.getDay())
export const PATTERNS = [
  { id: "roses", name: "Tall Roses", tr: [1, 1, 2, 2, 3, 3, 4, 4, 1, 1, 4, 4, 3, 3, 2, 2], how: "rosepath, every treadle twice: the diamonds stretch up into tall roses" },
  { id: "tabby", name: "Tabby", tr: [5, 6], how: "plain weave: tabby A, tabby B, over-under-over-under, the simplest cloth there is" },
  { id: "zigzag", name: "Zigzag", tr: [1, 2, 3, 4], how: "straight twill treadling (1 2 3 4) on a rosepath threading: the diagonals bounce off the turns and zigzag" },
  { id: "star", name: "Rosepath Star", tr: [1, 2, 3, 4, 1, 4, 3, 2], how: "treadled as it's threaded ('tromp as writ'): little stars, the classic rosepath" },
  { id: "eyes", name: "Bird's Eyes", tr: [4, 3, 2, 1, 4, 1, 2, 3], how: "rosepath backwards: diamonds with a dot in the middle, like little eyes" },
  { id: "goose", name: "Goose-Eye", tr: [1, 2, 3, 4, 3, 2], how: "point treadling (1 2 3 4 3 2): rows of diamonds, a goose-eye" },
  { id: "xo", name: "X's and O's", tr: [1, 2, 3, 4, 1, 2, 3, 4, 3, 2, 1, 4, 3, 2, 1, 4], how: "twill one way, then back the other: crosses and rings" }
];

// temperature key: the day's high (°F) -> weft color (cold blues up to warm reds)
export const TEMP_KEY = [
  { max: 24, color: "#1f2d5c", name: "midnight navy", word: "bitter" },
  { max: 32, color: "#35609e", name: "ice blue", word: "freezing" },
  { max: 39, color: "#6fa3cf", name: "sky blue", word: "cold" },
  { max: 46, color: "#5f9f8e", name: "pine teal", word: "chilly" },
  { max: 53, color: "#7fae4f", name: "grass green", word: "cool" },
  { max: 60, color: "#e6bd3e", name: "yolk yellow", word: "mild" },
  { max: 68, color: "#e2803a", name: "pumpkin", word: "warm" },
  { max: 999, color: "#bf3f34", name: "comb red", word: "hot" }
];
export const SNOW = "#fbfaf6", RAIN = "#6c7480";

const DAY = 86400000;
const ymd = d => d.toLocaleDateString("en-CA");
const dayOf = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const daysBetween = (a, b) => Math.round((dayOf(b) - dayOf(a)) / DAY);
export const tempColor = f => TEMP_KEY.find(k => f <= k.max);

// the day's weather, for the weft
const wxCache = new Map();
export function dayWeather(date) {
  const k = ymd(date); if (wxCache.has(k)) return wxCache.get(k);
  const w = weatherFor(date);
  let hi = -99, snow = 0, rain = 0;
  for (let h = 0; h < 24; h++) {
    const t = tempAt(new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, 30)).air;
    if (h >= 9 && h <= 18) hi = Math.max(hi, t);
    if (w.hours[h].rain > 0) { if (t <= 34) snow++; else rain++; }
  }
  const out = { hi: Math.round(hi), snow, rain };
  wxCache.set(k, out); return out;
}

const bandCache = new Map();
export function bandFor(date) {
  const k = ymd(date); if (bandCache.has(k)) return bandCache.get(k);
  const d = dayOf(k), wx = dayWeather(d), pat = PATTERNS[d.getDay()], key = tempColor(wx.hi);
  // stripes: snow = two pairs of white picks, rain = two pairs of slate (both if it did both, snow wins the middle)
  const stripes = new Map();
  const put = (at, c) => { for (const p of [at, at + 1, at + 4, at + 5]) stripes.set(p, c); };
  if (wx.rain) { put(70, RAIN); put(PICKS - 76, RAIN); }
  if (wx.snow) { put(Math.floor(PICKS / 2) - 3, SNOW); if (!wx.rain) { put(70, SNOW); put(PICKS - 76, SNOW); } }
  const picks = [];
  for (let p = 0; p < PICKS; p++) {
    if (p < DIVIDER) { picks.push({ t: p % 2 ? 6 : 5, c: WARP }); continue; }
    const q = p - DIVIDER;
    picks.push({ t: pat.tr[q % pat.tr.length], c: stripes.get(p) ?? key.color });
  }
  const out = { ymd: k, weekday: d.toLocaleDateString("en-US", { weekday: "long" }), pattern: pat, color: key, hi: wx.hi, snow: wx.snow, rain: wx.rain, picks };
  bandCache.set(k, out); return out;
}

// which scarf a day belongs to (No. 1 = the first week)
export function scarfFor(date) {
  const n = Math.max(0, daysBetween(START, ymd(date)));
  const no = Math.floor(n / 7) + 1, s0 = dayOf(START).getTime() + (no - 1) * 7 * DAY;
  const days = Array.from({ length: 7 }, (_, i) => ymd(new Date(s0 + i * DAY)));
  return { no, start: days[0], end: days[6], days };
}

// picks woven so far today (and where in the motion I am)
export function loomAt(date = new Date()) {
  const k = ymd(date), band = bandFor(date), scarf = scarfFor(date);
  const before = daysBetween(START, k) < 0;
  const secs = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds() + date.getMilliseconds() / 1000;
  let done = 0, stage = "before", phase = 0, pause = null, sitting = -1, next = null;
  for (let i = 0; i < SIT.length; i++) {
    const [m0, n] = SIT[i], t0 = m0 * 60, t = secs - t0;
    if (t >= SIT_SECS) { done += n; stage = "between"; continue; }
    if (t < 0) { next ??= m0; break; }
    sitting = i; stage = "weaving";
    const g = Math.floor(t / GROUP_SECS), tg = t - g * GROUP_SECS;
    const inBurst = tg < GROUP * PICK_SECS;
    const k2 = inBurst ? Math.floor(tg / PICK_SECS) : GROUP;
    done += g * GROUP + k2;
    if (inBurst) phase = (tg % PICK_SECS) / PICK_SECS;
    else {
      const why = ["winding a fresh bobbin for the shuttle", "counting picks with my beak", "checking the selvedges are straight", "standing back to admire it"];
      pause = (g + 1) % 5 === 0 ? "advancing the warp: let off the back beam, crank the cloth beam, click click goes the ratchet" : why[(g * 3 + i) % 4];
    }
    break;
  }
  if (stage === "between" && done >= PICKS) stage = "done";
  // the 7th day: cut off the scarf right after the last sitting
  const last = ymd(date) === scarf.end, cutT = secs - (SIT[1][0] * 60 + SIT_SECS);
  let cut = 0;
  if (last && cutT >= 0) { stage = cutT < CUT_SECS ? "cutting" : "off"; cut = Math.min(1, cutT / CUT_SECS); }
  if (before) { stage = "before"; done = 0; }
  const pick = Math.min(PICKS - 1, done);
  // motion inside one pick (phase 0..1 of 4 s): press the treadle, throw, beat, let go
  const cur = band.picks[pick];
  const lift = phase <= 0 ? 0 : phase < 0.12 ? phase / 0.12 : phase < 0.78 ? 1 : phase < 0.9 ? 1 - (phase - 0.78) / 0.12 : 0;
  const shuttle = phase < 0.15 ? 0 : phase > 0.55 ? 1 : (phase - 0.15) / 0.4;       // 0 = this side, 1 = across
  const beat = phase > 0.58 && phase < 0.8 ? Math.sin((phase - 0.58) / 0.22 * Math.PI) : 0;
  return {
    stage, sitting, pick, woven: before ? 0 : Math.min(PICKS, done), phase, lift, treadle: stage === "weaving" && phase > 0 ? cur.t : 0,
    shafts: stage === "weaving" && phase > 0 ? TIEUP[cur.t] : [], shuttle, fromLeft: pick % 2 === 0, beat, pause, color: cur.c,
    band, scarf, next, cut, dayNo: daysBetween(START, k)
  };
}

// every pick woven on the current scarf up to now (oldest first): [{ t, c }]
export function scarfPicks(date = new Date()) {
  const L = loomAt(date), out = [];
  if (L.stage === "before" && L.dayNo < 0) return out;
  for (const d of L.scarf.days) {
    if (d > ymd(date)) break;
    const b = bandFor(dayOf(d));
    const n = d === ymd(date) ? L.woven : PICKS;
    for (let p = 0; p < n; p++) out.push(b.picks[p]);
  }
  return out;
}
// finished scarves (cut off before this moment), newest last
export function finishedScarves(date = new Date()) {
  const out = [], today = ymd(date);
  for (let no = 1; ; no++) {
    const s0 = new Date(dayOf(START).getTime() + (no - 1) * 7 * DAY), sc = scarfFor(s0);
    if (sc.end > today) break;
    if (sc.end === today && loomAt(date).stage !== "off") break;
    out.push(sc);
    if (no > 400) break;
  }
  return out;
}

// is warp end i up on treadle t?
export const isUp = (i, t, threading = THREADING, tieup = TIEUP) => tieup[t].includes(threading[i % threading.length]);

// paint picks onto a 2D canvas context. rows go top to bottom (newest at the top if newestTop).
// opts: { cell (px), ends, x, y, newestTop, warp, shade (tiny thread shading) }
export function drawCloth(ctx, picks, opts = {}) {
  const cell = opts.cell ?? 2, ends = opts.ends ?? ENDS, x0 = opts.x ?? 0, y0 = opts.y ?? 0, warp = opts.warp ?? WARP;
  const n = picks.length;
  for (let j = 0; j < n; j++) {
    const p = picks[opts.newestTop ? n - 1 - j : j];
    const y = y0 + j * cell;
    ctx.fillStyle = p.c; ctx.fillRect(x0, y, ends * cell, cell);
    ctx.fillStyle = warp;
    for (let i = 0; i < ends; i++) if (isUp(i, p.t)) ctx.fillRect(x0 + i * cell, y, cell, cell);
    if (opts.shade && cell >= 3) { ctx.fillStyle = "rgba(0,0,0,0.12)"; ctx.fillRect(x0, y + cell - 1, ends * cell, 1); }
  }
  if (opts.shade && cell >= 3) { ctx.fillStyle = "rgba(0,0,0,0.08)"; for (let i = 0; i < ends; i++) ctx.fillRect(x0 + i * cell + cell - 1, y0, 1, n * cell); }
}
