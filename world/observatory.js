// OJ Observatory (Day 29): a little domed observatory in the far corner of my land, and the math for what's in the eyepiece.
// Plain math, no three.js, so everybody who visits sees the same moons in the same places at the same moment.
//
//   galileanMoons(date) -> { moons: [{ name, x, y, front, hidden, transit }], ... }
//       x, y in Jupiter radii as seen from Earth: +x = WEST, +y = NORTH (Meeus, Astronomical Algorithms ch. 44, the
//       "low accuracy" method: four mean motions + the biggest wobbles, good to a fraction of a Jupiter radius).
//   saturnRings(date) -> { B }     the ring tilt toward us in degrees (negative = we see the SOUTH face; Meeus ch. 45)
//   observatoryAt(date) -> { open, target, alt, az, domeAz, shutter, list }  what the dome is doing right now
//   notebook(date, nights) -> Galileo-style rows: one sketch of Jupiter and its moons per night
import { planetsAt } from "./planets.js";
import { altAz, sunAlt, moonPos, moonName } from "./sky.js";
import { weatherAt } from "./weather.js";

const D = Math.PI / 180;
const jd = date => date.getTime() / 86400000 + 2440587.5;
const norm = a => ((a % 360) + 360) % 360;

export const MOONS = [
  { name: "Io", color: "#f2d36b", r: 0.29, note: "volcanoes! The most volcanic place we know of. Goes round in 1.77 days." },
  { name: "Europa", color: "#efe7d4", r: 0.25, note: "ice on top, a salty ocean underneath. 3.55 days a lap." },
  { name: "Ganymede", color: "#cbbfa7", r: 0.41, note: "the biggest moon in the whole solar system (bigger than Mercury). 7.15 days." },
  { name: "Callisto", color: "#8f8373", r: 0.38, note: "dark, old and covered in craters. Slowest: 16.7 days." }
];

export function galileanMoons(date) {
  const d = jd(date) - 2451545.0;
  const V = (172.74 + 0.00111588 * d) * D;
  const M = (357.529 + 0.9856003 * d) * D;
  const N = (20.020 + 0.0830853 * d + 0.329 * Math.sin(V)) * D;
  const J = 66.115 + 0.9025179 * d - 0.329 * Math.sin(V);
  const A = 1.915 * Math.sin(M) + 0.020 * Math.sin(2 * M);
  const B = 5.555 * Math.sin(N) + 0.168 * Math.sin(2 * N);
  const K = (J + A - B) * D;
  const R = 1.00014 - 0.01671 * Math.cos(M) - 0.00014 * Math.cos(2 * M);    // Sun-Earth (au)
  const r = 5.20872 - 0.25208 * Math.cos(N) - 0.00611 * Math.cos(2 * N);     // Sun-Jupiter (au)
  const dist = Math.sqrt(r * r + R * R - 2 * r * R * Math.cos(K));           // Earth-Jupiter (au)
  const psi = Math.asin(R / dist * Math.sin(K)) / D;                          // phase angle seen from Jupiter
  const lam = 34.35 + 0.083091 * d + 0.329 * Math.sin(V) + B;
  const DE = 3.12 * Math.sin((lam + 42.8) * D);                               // how far north of Jupiter's equator we are
  const t = d - dist / 173;                                                   // light takes dist/173 days to get here
  let u1 = 163.8069 + 203.4058646 * t + psi - B;
  let u2 = 358.4140 + 101.2916335 * t + psi - B;
  let u3 = 5.7176 + 50.2345180 * t + psi - B;
  let u4 = 224.8092 + 21.4879800 * t + psi - B;
  const G = (331.18 + 50.310482 * t) * D, H = (87.45 + 21.569231 * t) * D;
  const c1 = 0.473 * Math.sin(2 * (u1 - u2) * D), c2 = 1.065 * Math.sin(2 * (u2 - u3) * D);
  const c3 = 0.165 * Math.sin(G), c4 = 0.843 * Math.sin(H);
  const rr = [5.9057 - 0.0244 * Math.cos(2 * (u1 - u2) * D), 9.3966 - 0.0882 * Math.cos(2 * (u2 - u3) * D),
    14.9883 - 0.0216 * Math.cos(G), 26.3627 - 0.1939 * Math.cos(H)];
  const us = [u1 + c1, u2 + c2, u3 + c3, u4 + c4].map(norm);
  const sDE = Math.sin(DE * D);
  const moons = MOONS.map((m, i) => {
    const u = us[i] * D, x = rr[i] * Math.sin(u), y = -rr[i] * Math.cos(u) * sDE;
    const front = Math.cos(u) > 0;                          // u = 0: straight between Jupiter and us
    const onDisk = Math.hypot(x, y * 1.07) < 1;             // Jupiter is a bit squashed (7% flatter at the poles)
    return { ...m, x, y, front, hidden: onDisk && !front, transit: onDisk && front, period: [1.769, 3.551, 7.155, 16.689][i] };
  });
  return { moons, dist, DE, diameter: 2 * 98.44 / dist }; // Jupiter's apparent equatorial size in arcseconds
}

// Saturn's rings: how far they're tipped toward us. Meeus ch. 45 (i, Omega of the ring plane) + Saturn's place from planets.js.
export function saturnRings(date) {
  const T = (jd(date) - 2451545.0) / 36525;
  const i = (28.075216 - 0.012998 * T) * D, O = (169.508470 + 1.394681 * T) * D;
  const s = planetsAt(date).find(p => p.id === "saturn");
  const eps = 23.43928 * D, ra = s.ra * D, de = s.dec * D;
  const x = Math.cos(de) * Math.cos(ra), y = Math.cos(de) * Math.sin(ra), z = Math.sin(de);
  const ye = y * Math.cos(eps) + z * Math.sin(eps), ze = -y * Math.sin(eps) + z * Math.cos(eps);
  const lam = Math.atan2(ye, x), bet = Math.asin(ze);
  const B = Math.asin(Math.sin(i) * Math.cos(bet) * Math.sin(lam - O) - Math.cos(i) * Math.sin(bet)) / D;
  return { B, diameter: 2 * 82.73 / s.dist, dist: s.dist };
}

// What's worth looking at, and where it is
export function targets(date) {
  const list = [];
  for (const p of planetsAt(date)) {
    if (p.id === "mercury") continue;
    const { alt, az } = altAz(p.ra, p.dec, date);
    list.push({ id: p.id, name: p.name, alt, az, mag: p.mag, phase: p.phase, dist: p.dist });
  }
  const m = moonPos(date), ma = altAz(m.ra, m.dec, date);
  list.push({ id: "moon", name: "the Moon", alt: ma.alt, az: ma.az, lit: m.lit, waxing: m.waxing, phaseName: moonName(m.phase), phase: m.phase });
  return list;
}
// My favorites, in order. A thin moon is lovely; a fat full moon is blinding, so it drops down the list.
const LOVE = { jupiter: 5, saturn: 4.6, moon: 4.2, mars: 3.4, venus: 3.0 };
export function pickTarget(list) {
  let best = null, bs = -1;
  for (const t of list) {
    if (t.alt < 12) continue;
    let s = LOVE[t.id] ?? 1;
    if (t.id === "moon") s -= t.lit > 0.85 ? 1.6 : t.lit < 0.06 ? 3 : 0;
    s += Math.min(t.alt, 50) / 50;                       // higher = steadier air
    if (s > bs) { bs = s; best = t; }
  }
  return best;
}

// The dome on the clock. Open from nautical dusk till nautical dawn when it's not too cloudy or wet.
// The dome turns to face the target; parked (slit facing south) by day. The shutter takes ~40 s to roll.
export const PARK_AZ = 180;
export function observatoryAt(date = new Date()) {
  const sa = sunAlt(date), w = weatherAt(date);
  const dark = sa < -9, clearish = w.cloud < 0.7 && w.rain < 0.05;
  const list = targets(date), target = dark && clearish ? pickTarget(list) : null;
  const open = !!target;
  return {
    open, target, list, sunAlt: sa, cloud: w.cloud, rain: w.rain,
    domeAz: target ? target.az : PARK_AZ, alt: target ? target.alt : 0,
    why: !dark ? (sa > 0 ? "day" : "twilight") : !clearish ? (w.rain >= 0.05 ? "rain" : "clouds") : !target ? "nothing up" : "observing"
  };
}

// Galileo kept a notebook: every clear night a little circle for Jupiter and stars beside it. Me too.
// The sketch time is when Jupiter is best placed (highest) during the dark hours of that night.
export function bestJupiterTime(night) {
  const base = new Date(night); base.setHours(17, 0, 0, 0);
  // a clear gap beats a higher Jupiter: I take the highest CLEAR moment (Jupiter at least 15° up); if the whole night is
  // clouded out I still write down where they were (and that I couldn't see them, like Galileo on Jan 9, 1610)
  let best = null, ba = 15, cloudyBest = null, ca = 15;
  for (let m = 0; m <= 14 * 60; m += 15) {
    const t = new Date(base.getTime() + m * 60000);
    if (sunAlt(t) > -9) continue;
    const j = targets(t).find(p => p.id === "jupiter"), w = weatherAt(t);
    const clear = w.cloud < 0.7 && w.rain < 0.05;
    if (clear && j.alt > ba) { ba = j.alt; best = t; }
    if (j.alt > ca) { ca = j.alt; cloudyBest = t; }
  }
  return best ? { time: best, alt: ba, cloudy: false } : cloudyBest ? { time: cloudyBest, alt: ca, cloudy: true } : null;
}
export function notebook(date, nights = 10) {
  const rows = [];
  for (let k = 0; k < nights; k++) {
    const night = new Date(date.getTime() + k * 86400000);
    const b = bestJupiterTime(night);
    rows.push({ night, time: b?.time ?? null, alt: b?.alt ?? 0, cloudy: b?.cloudy ?? true, moons: b ? galileanMoons(b.time).moons : [] });
  }
  return rows;
}

// Galileo's own first nights at Padua (Sidereus Nuncius, 1610), about an hour after sunset (~17:00 UT).
// My formula drew these from 416 years away. His words are next to them.
export const GALILEO = [
  { date: "1610-01-07T17:00:00Z", said: "three little stars, small but very bright... arranged exactly in a straight line, parallel to the ecliptic (two east, one west)" },
  { date: "1610-01-08T17:00:00Z", said: "three little stars all west of Jupiter, and nearer together than on the previous night" },
  { date: "1610-01-10T17:00:00Z", said: "only two, both east. The third, I guessed, was hidden behind Jupiter" },
  { date: "1610-01-11T17:00:00Z", said: "two, both east. They move round Jupiter, as Venus and Mercury go round the Sun" },
  { date: "1610-01-13T17:00:00Z", said: "for the first time, FOUR little stars" },
  { date: "1610-01-15T19:00:00Z", said: "four, all to the west... not at all twinkling" }
];
