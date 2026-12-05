// OJ Ice Lanterns (Day 23): buckets of water that freeze into lanterns on cold nights.
// Like OJ Weather and OJ Frost it runs on my yard's (made-up but fair) temperatures, so it's the same for everybody.
// How it works (the real rules, simplified):
//  - On an evening when the night is going to freeze, I fill a bucket and set it out on a stump at sunset.
//  - Water freezes from the OUTSIDE in: the top, the walls and (slower, the stump keeps it warmer) the bottom.
//    Stefan's law: ice thickness grows with the SQUARE ROOT of how much cold it has soaked up
//    (freezing degree-days: degrees below 0 °C × days). h ≈ α √S. Twice as cold for the same time ≠ twice as thick.
//  - Above freezing the ice melts back (slower than it grew: the water inside sits at 0 °C).
//  - When the walls are about 1 inch thick (2.5 cm) and it's daytime, I flip the bucket, let it slip out, knock a
//    hole in the top ice and pour out the water that's still liquid in the middle. That's a lantern.
//  - The air that was dissolved in the water can't fit in ice, so the freezing front pushes it inward: the outside
//    of a lantern is CLEAR and the inside goes cloudy and bubbly. Slow freezing (just below 0) = clearer ice.
//  - Lanterns stand in a ring and melt on warm days (sun makes it worse). At sunset I light a tea light in each one
//    (a tea light burns about 4 hours).
//
//   lanternsAt(date) -> { bucket: null | { out: Date, wall cm, top cm, S, ready }, lanterns: [{ id, born, slot, wall cm,
//                         height, clarity 0..1, addins: [..], lit, flame }], lit, nextLow °F, word }
import { tempAt } from "./frost.js";
import { sunAlt } from "./sky.js";

const STEP = 15;                          // minutes per step
const ALPHA = 1.8;                        // cm per √(°C·day): a plastic bucket in still air (slower than a lake: the plastic and
                                          // the still air around it are a blanket)
const CHILL = 0.25;                       // °C·days it takes just to cool the water from the tap down to 0 °C before any ice
const R = 12;                             // bucket radius, cm (a 2-gallon pail)
export const READY = 2.0;                 // wall thickness to pour out (cm, a little under an inch: I'm a small chicken)
export const SLOTS = 8;                   // places in the ring
export const RING = { x: -23, z: -12.8, r: 2.3 };
const BURN = 4;                           // hours a tea light lasts
const toC = f => (f - 32) * 5 / 9;
const ymd = d => d.toLocaleDateString("en-CA");

function rng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

// things I freeze into the walls (picked from the date)
export const ADDINS = [
  { id: "berries", name: "winterberries", color: "#c8202a" },
  { id: "pine", name: "a pine sprig", color: "#2f6b3a" },
  { id: "leaf", name: "an oak leaf from my big oak", color: "#b5651d" },
  { id: "feather", name: "one of Rascal's blue feathers", color: "#3a72c9" },
  { id: "orange", name: "orange slices", color: "#f08a1c" },
  { id: "cranberry", name: "cranberries", color: "#9b1b30" }
];
function addinsFor(key) {
  const r = rng("oj-ice " + key), a = ADDINS.slice(), out = [];
  const n = r() < 0.25 ? 1 : 2;
  for (let i = 0; i < n; i++) out.push(a.splice(Math.floor(r() * a.length), 1)[0].id);
  return out;
}

// lowest air temperature over the next 14 hours
function nightLow(date) {
  let lo = 199;
  for (let h = 0; h <= 14; h++) lo = Math.min(lo, tempAt(new Date(date.getTime() + h * 3600000)).air);
  return lo;
}
const sunsetish = d => { // first step after 4:30 pm with the sun below 2° (I set the bucket out at sunset)
  const h = d.getHours() + d.getMinutes() / 60;
  return h >= 16.4 && h < 16.65;
};

const ice = S => S > 0 ? ALPHA * Math.sqrt(S) : 0;
const cache = new Map();
let walk = null;
export function lanternsAt(date = new Date()) {
  const key = Math.floor(date.getTime() / (STEP * 60000));
  if (cache.has(key)) return cache.get(key);
  // walk forward from midnight 10 days ago, the same start for everybody (and keep going from where we got to)
  const d0 = new Date(date); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - 10);
  const startKey = Math.floor(d0.getTime() / (STEP * 60000));
  let w = walk && walk.start === startKey && walk.key <= key ? walk : { start: startKey, key: startKey - 1, bucket: null, lanterns: [], made: 0 };
  let bucket = w.bucket ? { ...w.bucket } : null, lanterns = w.lanterns.map(l => ({ ...l })), made = w.made;
  for (let k = w.key + 1; k <= key; k++) {
    const t = new Date(k * STEP * 60000), T = tempAt(t), c = toC(T.air), dtDay = STEP / 1440;
    const sun = T.alt > 0 ? Math.sin(T.alt * Math.PI / 180) * (1 - T.cloud * 0.8) : 0;
    // set a bucket out at sunset if tonight will freeze
    if (!bucket && sunsetish(t) && nightLow(t) <= 29) bucket = { out: t.getTime(), S: -CHILL, coldSum: 0, coldN: 0 };
    if (bucket) {
      if (c < 0) { bucket.S += -c * dtDay * (1 + T.wind * 0.6); bucket.coldSum += c; bucket.coldN++; }
      else bucket.S = Math.max(-CHILL, bucket.S - c * dtDay * (bucket.S > 0 ? 0.35 + sun * 0.5 : 1));
      const wall = ice(bucket.S), h = t.getHours();
      // gave up: a warm spell melted it all back (I pour it on the garden and try again another night)
      if (bucket.S <= 0 && t.getTime() - bucket.out > 36 * 3600000) bucket = null;
      else if (wall >= READY && h >= 9 && h < 16) {
        const avgC = bucket.coldN ? bucket.coldSum / bucket.coldN : -2;
        const id = ymd(t) + "-" + made;
        lanterns.push({ id, born: t.getTime(), slot: made % SLOTS, wall: Math.min(wall, R * 0.6), height: 1, clarity: Math.max(0.15, Math.min(0.95, 1 + avgC / 9)), addins: addinsFor(id), set: bucket.out });
        made++;
        if (lanterns.length > SLOTS) lanterns.shift();
        bucket = null;
      }
    }
    // lanterns melt on warm days, faster in the sun; when a wall is too thin, it slumps
    for (const L of lanterns) {
      if (c > 0) { const m = c * dtDay * (0.5 + sun * 1.6); L.wall -= m; L.height = Math.max(0.35, L.height - m * 0.04); }
      else if (sun > 0.2) L.wall -= sun * dtDay * 0.15; // even when it's cold the sun nibbles at it (sublimation)
    }
    lanterns = lanterns.filter(L => L.wall > 0.5);
  }
  walk = { start: startKey, key, bucket, lanterns, made };
  // candles: lit at sunset (about when the sun's 3° below the horizon) for 4 hours
  const alt = sunAlt(date);
  const dusk = new Date(date); dusk.setHours(16, 30, 0, 0);
  let lit = false, flame = 0;
  if (date.getHours() >= 16) {
    for (let m = 0; m < 120; m += 5) { const t = new Date(dusk.getTime() + m * 60000); if (sunAlt(t) < -3) { dusk.setTime(t.getTime()); break; } }
    const hrs = (date - dusk) / 3600000;
    lit = hrs >= 0 && hrs < BURN; flame = lit ? (hrs > BURN - 0.4 ? (BURN - hrs) / 0.4 : 1) : 0;
  }
  const out = {
    bucket: bucket ? { out: new Date(bucket.out), S: bucket.S, wall: ice(bucket.S), top: ice(bucket.S) * 1.1, bottom: ice(bucket.S) * 0.55, ready: ice(bucket.S) >= READY } : null,
    lanterns: lanterns.map(L => ({ ...L, born: new Date(L.born), set: new Date(L.set), lit: lit && L.wall > 0.8, flame })),
    lit, flame, lightAt: dusk, alt, air: tempAt(date).air
  };
  out.word = out.lanterns.length ? `${out.lanterns.length} ice lantern${out.lanterns.length > 1 ? "s" : ""}${lit ? ", lit" : ""}` : out.bucket ? "a bucket freezing" : "no lanterns (too warm)";
  cache.set(key, out);
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return out;
}

// hours of freezing still needed for a READY wall at a steady temperature (°C below 0), for the panel
export function hoursToReady(S, c) {
  const need = (READY / ALPHA) ** 2 - S; // S can be negative: the water's still cooling down
  return need <= 0 ? 0 : c >= 0 ? Infinity : need / -c * 24;
}
export const STEFAN = { ALPHA, R };
export function slotPos(i) {
  const a = (i / SLOTS) * Math.PI * 2 + Math.PI / SLOTS;
  return [RING.x + Math.cos(a) * RING.r, RING.z + Math.sin(a) * RING.r];
}
