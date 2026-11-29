// Day 17: OJ Marble Machine. The layout (same numbers as marbles() in tools/blender/build.py) and the physics of one
// marble's trip, in the machine's own Blender-style coordinates: x = right, y = toward the back, z = up.
// Everything here is plain math, so the behavior (behaviors/marbles.js) can ask "where is marble 3 right now?".

export const R = 0.1;                       // marble radius
export const G = 9.8;                       // my machine's gravity (units/s²). Real gravity would be ~49 units/s² at my size: too fast to watch!
export const ROLL = 5 / 7;                  // a ROLLING ball only gets 5/7 of the push down a slope: the other 2/7 goes into spinning
export const WC = [-4.0, 2.15];             // treadwheel centre (x, z)
export const CUP_R = 1.9, CUPS = 12;        // noria cups on the wheel's back rim
export const PICK = (150 * Math.PI) / 180;  // a cup scoops a marble out of the trough here (angle from the top, clockwise from the front)
export const LIFT = (230 * Math.PI) / 180;  // ...carries it this far round, and tips it onto ramp 1 just past the top
export const RAMPS = [[[-3.2, 3.92], [3.3, 3.55]], [[3.3, 3.2], [-0.2, 2.98]], [[2.25, 1.42], [3.18, 1.36]]];
export const FUN = { x: -0.2, y: -0.6, rim: 2.95, r0: 0.6, hole: 2.45, r1: 0.08 };
export const BARS = [[0.5, 2.0], [0.85, 1.88], [1.2, 1.76], [1.55, 1.64], [1.9, 1.52]];
export const NOTES = [523.25, 587.33, 659.25, 783.99, 880.0]; // C D E G A: pentatonic, so nothing ever clashes
export const BITS = [[3.3, 1.2], [2.5, 1.05], [1.7, 0.9]];
export const BELL = [0.9, 0.95];
export const TROUGH = [[3.6, 0.7], [-3.05, 0.5]];
export const troughZ = x => TROUGH[1][1] + (TROUGH[0][1] - TROUGH[1][1]) * (x - TROUGH[1][0]) / (TROUGH[0][0] - TROUGH[1][0]);
export const SLOT = 0.21;                   // marbles queue up in the trough this far apart
export const cupPos = a => [WC[0] + CUP_R * Math.sin(a), 0, WC[1] + CUP_R * Math.cos(a)];

const lerp = (a, b, u) => a + (b - a) * u;
const P3 = (p, y = 0) => p.length === 3 ? p : [p[0], y, p[1]];

// rolling down a straight track from p0 to p1 (3D points), starting at speed v0. Returns the segment and the end speed.
function roll(p0, p1, v0, sound) {
  p0 = P3(p0); p1 = P3(p1);
  const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
  const sin = (p0[2] - p1[2]) / d;
  const a = Math.max(0.05, ROLL * G * sin - 0.12);          // rolling resistance in a wooden trough eats a little
  const t = (-v0 + Math.sqrt(v0 * v0 + 2 * a * d)) / a;
  return { seg: { dur: t, roll: true, sound, at: u => { const s = (v0 * u * t + 0.5 * a * (u * t) ** 2) / d; return [lerp(p0[0], p1[0], s), lerp(p0[1], p1[1], s), lerp(p0[2], p1[2], s)]; }, speed: u => v0 + a * u * t }, v: v0 + a * t };
}
// a little hop or drop (a parabola), from p0 to p1, going up by `lift` first
function hop(p0, p1, lift, sound, extra = {}) {
  p0 = P3(p0); p1 = P3(p1);
  const up = Math.max(0, lift), drop = Math.max(0, p0[2] + up - p1[2]);
  const dur = Math.sqrt((2 * up) / G) + Math.sqrt((2 * drop) / G) + 0.05;
  const apex = p0[2] + up;
  return { dur, sound, ...extra, at: u => {
    const x = lerp(p0[0], p1[0], u), y = lerp(p0[1], p1[1], u);
    // a parabola through p0 (u=0), the apex and p1 (u=1)
    const k = up > 0 ? Math.sqrt(up) / (Math.sqrt(up) + Math.sqrt(drop)) : 0;
    const z = u < k ? apex - up * ((k - u) / k) ** 2 : apex - drop * ((u - k) / (1 - k || 1)) ** 2;
    return [x, y, z];
  } };
}
// the vortex funnel: a log spiral down a "gravity well" (z = hole + k(1/r1 - 1/r)). The marble keeps its spin
// about the middle, so as the radius shrinks it has to go round faster and faster (like a skater pulling her arms in).
let FUNNEL = null;
function funnel(v0) {
  const { x, y, rim, r0, hole, r1 } = FUN;
  const k = (rim - hole) / (1 / r1 - 1 / r0), c = 0.085;   // c: how fast the spiral closes in (about 4 turns)
  const zOf = r => rim - k * (1 / r - 1 / r0);
  const pts = []; let th = Math.PI / 2, r = r0, v = v0, t = 0, z = rim;
  while (r > r1) {
    const dth = 0.03; const ds = r * dth * Math.sqrt(1 + c * c);
    const dt = ds / v; th += dth; r *= Math.exp(-c * dth);
    const z2 = zOf(r); v = Math.sqrt(Math.max(0.2, v * v + 2 * ROLL * G * (z - z2))) * (1 - 0.0025); z = z2; t += dt;
    pts.push([t, x + r * Math.cos(th), y + r * Math.sin(th), z, v / r]);
  }
  const T = t;
  return { dur: T, roll: true, funnel: true, at: u => {
    const tt = u * T; let i = pts.findIndex(p => p[0] >= tt); if (i < 0) i = pts.length - 1;
    const p = pts[i]; return [p[1], p[2], p[3]];
  }, spin: u => { const tt = u * T; const p = pts.find(q => q[0] >= tt) ?? pts[pts.length - 1]; return p[4]; } };
}

// The whole trip from the top of the wheel to the trough. `bits` = the counter BEFORE this marble (it gets changed!).
// Returns { segs, bits (after), overflow, out (x where it lands in the trough) }.
export function trip(bits) {
  const segs = []; let r;
  const start = cupPos(LIFT + PICK);
  r = roll([RAMPS[0][0][0], 0, RAMPS[0][0][1]], RAMPS[0][1], 0.9, "tip"); segs.push(hop(start, [RAMPS[0][0][0], 0, RAMPS[0][0][1]], 0.02, "clack"), r.seg);
  segs.push(hop(RAMPS[0][1], RAMPS[1][0], 0, "clack"));
  r = roll(RAMPS[1][0], RAMPS[1][1], 0.4); segs.push(r.seg);
  segs.push(funnel(r.v));
  segs.push(hop([FUN.x, FUN.y, FUN.hole], [FUN.x, FUN.y, 2.2], 0, "plop"));
  r = roll([FUN.x, FUN.y, 2.2], [0.2, 0, 2.1], 0.3); segs.push(r.seg);
  let prev = [0.2, 2.1];
  BARS.forEach((b, i) => { segs.push(hop(prev, b, 0.06, "note", { note: i })); prev = b; });
  segs.push(hop(prev, RAMPS[2][0], 0.05, "clack"));
  r = roll(RAMPS[2][0], RAMPS[2][1], 0.6); segs.push(r.seg);
  segs.push(hop(RAMPS[2][1], BITS[0], 0, "clack"));
  bits = bits.slice(); let overflow = false, out;
  for (let k = 0; k < 3; k++) {
    const [bx, bz] = BITS[k];
    segs.push({ dur: 0.12, at: () => [bx, 0, bz], sound: "flip", flip: k, to: 1 - bits[k] });
    if (bits[k] === 0) { // 0 -> 1: this marble is done. Off the right side and down into the trough.
      bits[k] = 1; out = bx + 0.24; segs.push(hop([bx, bz], [out, troughZ(out)], 0.04, "clack")); break;
    }
    bits[k] = 0;          // 1 -> 0: CARRY. Roll on to the next bit (worth twice as much)
    const nxt = k < 2 ? BITS[k + 1] : [BELL[0] + 0.1, BELL[1] - 0.05];
    r = roll([bx - 0.2, 0, bz - 0.07], [nxt[0] + 0.15, 0, nxt[1] + 0.05], 0.3); segs.push(hop([bx, bz], [bx - 0.2, bz - 0.07], 0, null), r.seg);
    if (k < 2) segs.push(hop([nxt[0] + 0.15, nxt[1] + 0.05], nxt, 0.02, null));
    else { overflow = true; out = BELL[0]; segs.push({ dur: 0.15, at: () => [nxt[0] + 0.15, 0, nxt[1] + 0.05], sound: "bell" }); segs.push(hop([nxt[0] + 0.15, nxt[1] + 0.05], [out, troughZ(out)], 0, "clack")); }
  }
  let t = 0; for (const s of segs) { s.t0 = t; t += s.dur; }
  return { segs, dur: t, bits, overflow, out };
}
// where is a marble `t` seconds into its trip? (and which segment is it on)
export function tripAt(tr, t) {
  let s = tr.segs.find(x => t < x.t0 + x.dur) ?? tr.segs[tr.segs.length - 1];
  const u = Math.min(1, Math.max(0, (t - s.t0) / s.dur));
  return { pos: s.at(u), seg: s, u };
}
