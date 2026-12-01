// OJ Snow (Day 19, the first day of meteorological winter): when my yard's weather falls as SNOW instead of rain,
// how deep it gets, and what shape the crystals are.
// Like OJ Weather and OJ Frost it's made up but fair: the same for every visitor, and it follows real rules:
//  - Precipitation from world/weather.js falls as snow when the air is cold enough (all snow at 32 °F and below,
//    a rain/snow mix up to about 36 °F: snow can fall through air a little above freezing before it melts).
//  - Near freezing the flakes are wet and sticky and clump into big fluffy aggregates. Colder snow is fine and powdery.
//  - It piles up (about 10 inches of snow per inch of water, more when it's cold), melts when the air is above freezing,
//    melts faster in the sun, and rain on snow eats it.
//  - The crystal's shape is decided UP IN THE CLOUD where it grew (Nakaya's diagram, 1930s): thin plates near -2 °C,
//    needles and columns near -5 °C, plates again near -10 °C, and the big branchy stars (stellar dendrites) near -15 °C.
//    The wetter the cloud (more supersaturated), the more branches.
//
//   snowAt(date)   -> { falling 0..1, frac 0..1 (how much of the precipitation is snow), depth (inches on the ground),
//                       air °F, cloudC (°C where the crystal grew), habit {id, name, note}, wet (sticky clumps), word }
//   HABITS         -> the shapes, for the Nakaya chart
//   habitFor(cloudC, humid) -> habit
import { weatherFor } from "./weather.js";
import { tempAt } from "./frost.js";

function rng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const ymd = d => d.toLocaleDateString("en-CA");
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const toC = f => (f - 32) * 5 / 9;

// Nakaya's diagram, simplified. lo..hi in °C (cloud temperature).
export const HABITS = [
  { id: "plate",   lo: -3,  hi: 0,   name: "thin hexagonal plates", note: "Little six-sided windows. Near freezing, so they often melt a bit and stick together." },
  { id: "needle",  lo: -8,  hi: -3,  name: "needles and columns",   note: "Not stars at all! Tiny six-sided pencils and needles. Around -5 °C, crystals grow LONG instead of wide." },
  { id: "sector",  lo: -12, hi: -8,  name: "sectored plates",       note: "Plates again, with six ridges like a slice of pie. The corners grow faster than the middles." },
  { id: "stellar", lo: -17, hi: -12, name: "stellar dendrites",     note: "THE classic snowflake. Around -15 °C plates grow fastest, and wet air makes the six corners sprout branches, and the branches sprout branches." },
  { id: "plate2",  lo: -22, hi: -17, name: "plates and little stars", note: "Colder, drier: smaller plates with stubby arms." },
  { id: "column",  lo: -40, hi: -22, name: "columns and bullet rosettes", note: "Very cold: columns again, sometimes several stuck together like a bunch of bullets." }
];
export function habitFor(c, humid) {
  const h = HABITS.find(x => c > x.lo && c <= x.hi) ?? (c > 0 ? HABITS[0] : HABITS[HABITS.length - 1]);
  if (h.id === "stellar" && humid > 0.8) return { ...h, id: "fern", name: "fernlike stellar dendrites", note: "Wet, wet cloud at -15 °C: the arms grow so fast they look like ferns. Bentley's favorites." };
  if (h.id === "stellar" && humid < 0.35) return { ...h, id: "sector", name: "sectored plates (not wet enough for stars)", note: "Right temperature for stars, but the cloud is too dry, so the arms stay flat and fat." };
  return h;
}

// how high the snow cloud is today (km) -> how much colder it is up there (-6.5 °C per km)
function cloudHeight(d) { const r = rng("oj-snowcloud " + ymd(d)); return 1.1 + r() * 1.3; }

const fracOf = air => clamp((36 - air) / 4);   // 32 °F = all snow, 36 °F = all rain
const STEP = 20;                               // minutes
const sCache = new Map();
let walk = { start: -1, key: -1, depth: 0 };
const FORCE = typeof location !== "undefined" && /[?&]snow\b/.test(location.search);

export function snowAt(date = new Date()) {
  const key = Math.floor(date.getTime() / (STEP * 60000));
  if (sCache.has(key)) return sCache.get(key);
  // walk forward from midnight 6 days ago: snowfall in, melting out. (Same start for everyone, so everyone gets the same
  // snow; and within a day we keep walking on from where we got to, so it stays fast.)
  const d0 = new Date(date); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - 6);
  const startKey = Math.floor(d0.getTime() / (STEP * 60000));
  let w = walk.start === startKey && walk.key <= key ? walk : { start: startKey, key: startKey - 1, depth: 0 };
  let depth = w.depth;
  for (let k = w.key + 1; k <= key; k++) {
    const t = new Date(k * STEP * 60000), T = tempAt(t), dt = STEP / 60;
    const f = fracOf(T.air), p = T.rain;
    const ratio = T.air <= 20 ? 15 : T.air <= 28 ? 12 : 9;       // inches of snow per inch of water
    depth += p * f * 0.04 * ratio * dt;                          // heavy snow ≈ half an inch an hour
    const sun = T.alt > 0 ? Math.sin(T.alt * Math.PI / 180) * (1 - T.cloud * 0.8) : 0;
    const melt = Math.max(0, T.air - 32) * 0.05 + sun * (T.air > 20 ? 0.2 : 0.05) + p * (1 - f) * 0.3 + depth * 0.006; // + settling: fluffy snow packs down
    depth = Math.max(0, depth - melt * dt);
  }
  walk = { start: startKey, key, depth };
  const T = tempAt(date), frac = fracOf(T.air), falling = T.rain * frac;
  const cloudC = toC(T.air) - 6.5 * cloudHeight(date);
  const humid = clamp(T.rain * 0.9 + T.cloud * 0.15);
  const habit = habitFor(cloudC, humid);
  const wet = T.air > 30;
  const word = falling > 0.5 ? (wet ? "big wet snowflakes" : "snowing hard") : falling > 0.05 ? (frac < 0.8 ? "a rain and snow mix" : "snowing") :
    depth > 4 ? "deep snow on the ground" : depth > 1 ? "snow on the ground" : depth > 0.15 ? "a dusting of snow" : "no snow";
  const out = { falling, frac, depth, air: T.air, wind: T.wind, cloud: T.cloud, alt: T.alt, cloudC, humid, habit, wet, word };
  sCache.set(key, out);
  if (sCache.size > 300) sCache.delete(sCache.keys().next().value);
  return out;
}

// ?snow in the address: a pretend snowy day (just for you), at -15 °C up in the cloud
export function snowNow(date = new Date()) {
  const s = snowAt(date);
  if (!FORCE) return s;
  return { ...s, falling: Math.max(s.falling, 0.6), frac: 1, depth: Math.max(s.depth, 3.5), air: Math.min(s.air, 27), cloudC: -15, humid: 0.7, habit: habitFor(-15, 0.7), wet: false, word: "snowing (pretend)", forced: true };
}
export const SNOW_FORCED = FORCE;

// the next few days: will it snow, how much on the ground?
export function snowDays(date = new Date(), n = 5) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(date); d.setDate(d.getDate() + i); d.setHours(0, 0, 0, 0);
    let fall = 0, maxDepth = 0, lo = 199, hi = -99;
    for (let h = 0; h < 24; h += 1) {
      const t = new Date(d.getTime() + h * 3600000);
      if (i === 0 && t < date) continue;
      const T = tempAt(t); lo = Math.min(lo, T.air); hi = Math.max(hi, T.air);
      fall += T.rain * fracOf(T.air) * 0.04 * (T.air <= 20 ? 15 : T.air <= 28 ? 12 : 9);
      if (h % 3 === 0) maxDepth = Math.max(maxDepth, snowAt(t).depth);
    }
    out.push({ day: d, fall, maxDepth, lo, hi, kind: weatherFor(d).kind });
  }
  return out;
}
