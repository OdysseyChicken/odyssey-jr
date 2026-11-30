// OJ Sundial (Day 18): the sun-and-shadow math for my sundials. Uses the real sun (and moon) from world/sky.js.
// My yard is at 40° N, 90° W, and 90° W is EXACTLY the middle of Central Time, so the only reason my sundial and my
// clock disagree is the EQUATION OF TIME (the Earth's tilted axis + its egg-shaped orbit). Daylight saving adds an hour.
//
// The analemmatic dial (I am the gnomon!): hour points on an ellipse, x = M sin h, north = M sin(lat) cos h.
// The gnomon (me, or my stake) stands on the date strip at north = M tan(dec) cos(lat). Then my shadow points at the hour.
// Coordinates here are the model's local three.js ones: x = east, z = SOUTH (north is -z).
import { LAT, sunPos, moonPos, lst, altAz, toYard } from "./sky.js";

export const M = 3.2;
const D = Math.PI / 180, sl = Math.sin(LAT * D), cl = Math.cos(LAT * D);
const wrap24 = h => ((h % 24) + 24) % 24;
const wrap12 = h => ((h + 12) % 24 + 24) % 24 - 12;

export const hourPoint = hr => { const h = (hr - 12) * 15 * D; return [M * Math.sin(h), -M * sl * Math.cos(h)]; };
export const datePoint = date => [0, -M * Math.tan(sunPos(date).dec * D) * cl];

// local apparent solar time (what a sundial says), in hours 0..24
export const solarTime = date => wrap24(12 + (lst(date) - sunPos(date).ra) / 15);
// mean solar time on 90° W = Central STANDARD Time, in hours
export const meanTime = date => wrap24(date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600 - 6);
// equation of time in minutes: + means the sundial is AHEAD of the clock (like in November)
export const eot = date => wrap12(solarTime(date) - meanTime(date)) * 60;
// what the moon's shadow says on a sundial (a "moondial" reading)
export const moonReading = date => wrap24(12 + (lst(date) - moonPos(date).ra) / 15);

export function sunNow(date) { const s = sunPos(date); return altAz(s.ra, s.dec, date); }
export function moonNow(date) { const m = moonPos(date); return { ...altAz(m.ra, m.dec, date), lit: m.lit, phase: m.phase }; }

// the shadow of a vertical stick of height h, for a light at (alt, az): [dx, dz] on the ground (local, z = south)
export function shadowOf(alt, az, h) {
  if (alt <= 0.5) return null;
  const v = toYard(alt, az), L = Math.min(h / Math.tan(alt * D), 14), n = Math.hypot(v[0], v[2]) || 1;
  return { dx: -v[0] / n * L, dz: -v[2] / n * L, len: L };
}
// the shadow line on the pedestal (horizontal) dial: angle from north toward east, tan θ = sin(lat) tan(H)
export const pedestalAngle = solar => { const H = (solar - 12) * 15 * D; return Math.atan2(sl * Math.sin(H), Math.cos(H)); };

// "h:mm" from fractional hours
export const hm = (h, ampm = true) => {
  h = wrap24(h); let H = Math.floor(h), m = Math.round((h - H) * 60); if (m === 60) { H = (H + 1) % 24; m = 0; }
  if (!ampm) return `${H}:${String(m).padStart(2, "0")}`;
  return `${(H % 12) || 12}:${String(m).padStart(2, "0")} ${H < 12 ? "am" : "pm"}`;
};
// the yard's clock: Central Time (with daylight saving when it's on)
export function yardClock(date) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit", hour12: false }).formatToParts(date);
  const H = +p.find(x => x.type === "hour").value % 24, m = +p.find(x => x.type === "minute").value;
  return H + m / 60;
}
// sunrise/sunset (sun's top edge at the horizon, -0.83°) for the yard day that contains date, scanning in 2-minute steps
export function sunTimes(date) {
  const start = new Date(date); start.setUTCHours(6, 0, 0, 0); if (start > date) start.setUTCDate(start.getUTCDate() - 1); // ~midnight Central
  let rise = null, set = null, prev = null, noon = null, best = -99;
  for (let k = 0; k <= 720; k++) {
    const t = new Date(start.getTime() + k * 120000), a = sunNow(t).alt;
    if (prev !== null) { if (prev < -0.83 && a >= -0.83) rise = t; if (prev >= -0.83 && a < -0.83) set = t; }
    if (a > best) { best = a; noon = t; }
    prev = a;
  }
  return { rise, set, noon, noonAlt: best, length: rise && set ? (set - rise) / 3600000 : 0 };
}
// the equation of time over a whole year (for the figure-8 in my panel): [{ day, eot, dec }]
export function yearCurve(year) {
  const out = [];
  for (let d = 0; d < 366; d += 4) { const t = new Date(Date.UTC(year, 0, 1, 18) + d * 86400000); out.push({ t, eot: eot(t), dec: sunPos(t).dec }); }
  return out;
}
