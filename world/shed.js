// OJ Shed (Day 22): where Biscuit sleeps. Plain math like world/rail.js, so she's in the same place for everybody.
//
// Every evening after the last train (7:56 pm) she leaves her cars at Coop Junction and runs light engine round the
// west side, off the main line at a turnout, down a spur onto the TURNTABLE. The turntable's little vacuum motor is
// fed by Biscuit's own vacuum ejector through a hose (that's how lots of British tables worked: Ransomes & Rapier,
// Cowans Sheldon), so she turns HERSELF round, 135°, till her bunker points at the shed. Then she backs in, and the
// doors shut. Overnight her fire is BANKED: pushed up under the firehole, a little fresh coal, damper nearly shut, so
// it smoulders all night instead of going out. A wisp comes out of the smoke jack.
// At 4 am the steam raiser comes with his lamp and wakes the fire up (raising steam takes hours). At 6:20 the doors
// open, she rolls out chimney-first, turns, and backs down to the platform to pick up her cars for the 7:00.
import { trackAt, LENGTH } from "./rail.js";

export const T = { x: -35, z: 11 };          // turntable center
export const TT_R = 2.45;                    // turntable pit radius
export const SHED = { x: -35, z: 3.6 };      // shed center (doors face south, +z, at z = SHED.z + 3.7)
export const PARK = { x: -35, z: 2.7 };      // where Biscuit sleeps (bunker toward the back wall)
const YAW_SHED = 0;                          // she sleeps facing the doors (+z), chimney under the smoke jack

// the turnout: where the spur leaves the main line, on the west side going north
export const S_TURNOUT = (() => {
  let best = 0, bd = 1e9;
  for (let s = 0; s < LENGTH / 2; s += 0.05) { const p = trackAt(s); if (p.x < 0 && Math.abs(p.z - 19.5) < bd) { bd = Math.abs(p.z - 19.5); best = s; } }
  return best;
})();

// route A: station (s = 0) → along the loop → turnout → spur (a cubic Bézier) → the turntable's center
const A = [];
{
  for (let s = 0; s < S_TURNOUT; s += 0.25) { const p = trackAt(s); A.push([p.x, p.z]); }
  const p0 = trackAt(S_TURNOUT), d0 = [Math.sin(p0.yaw), Math.cos(p0.yaw)];
  const din = [T.x - p0.x, T.z - p0.z], dl = Math.hypot(...din); din[0] /= dl; din[1] /= dl;
  const P0 = [p0.x, p0.z], P1 = [p0.x + d0[0] * 4, p0.z + d0[1] * 4], P3 = [T.x, T.z], P2 = [T.x - din[0] * 4.5, T.z - din[1] * 4.5];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    A.push([b[0] * P0[0] + b[1] * P1[0] + b[2] * P2[0] + b[3] * P3[0], b[0] * P0[1] + b[1] * P1[1] + b[2] * P2[1] + b[3] * P3[1]]);
  }
}
const cum = [0]; for (let i = 1; i < A.length; i++) cum.push(cum[i - 1] + Math.hypot(A[i][0] - A[i - 1][0], A[i][1] - A[i - 1][1]));
export const LEN_A = cum[cum.length - 1];
function alongA(d) {
  d = Math.max(0, Math.min(LEN_A - 1e-6, d));
  let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m; else hi = m; }
  const f = (d - cum[lo]) / ((cum[hi] - cum[lo]) || 1), a = A[lo], b = A[hi];
  return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
export const YAW_ARRIVE = alongA(LEN_A - 0.3).yaw;          // which way she faces when she rolls onto the table
export const LEN_B = T.z - PARK.z;                          // table center → her sleeping spot (straight north)
export const spurPoints = () => A.slice(A.length - 61).map(([x, z]) => ({ x, z }));      // just the spur, for drawing

// turning: shortest way round, but the deck is symmetric so we compare mod 180° for the deck
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const TURN = wrap(YAW_SHED - YAW_ARRIVE);                   // ~ +135°
const TURN_RATE = 0.035;                                    // rad/s (a full turn ~2 min: vacuum motors are gentle)

// ---------- the moves (seconds) ----------
const smooth = f => f * f * (3 - 2 * f);
const segs = (list) => { let t = 0; return list.map(s => { const o = { ...s, t0: t }; t += s.dur; o.t1 = t; return o; }); };
const RUN_A = LEN_A / 1.6, TURN_T = Math.abs(TURN) / TURN_RATE, RUN_B = LEN_B / 0.7;
export const EVENING = segs([
  { k: "uncouple", dur: 25 },                // brakes on, uncouple, two short toots ("okay")
  { k: "runA", dur: RUN_A },                 // light engine round to the turnout and down the spur
  { k: "hose", dur: 15 },                    // stop dead center, lock off, hose onto the vacuum motor
  { k: "turn", dur: TURN_T },                // she turns herself round
  { k: "doors", dur: 12 },                   // lock off, hose off, the shed road is clear
  { k: "backB", dur: RUN_B },                // back in, gently
  { k: "bank", dur: 20 },                    // doors shut; fire banked
]);
export const MORNING = segs([
  { k: "doors", dur: 12 },
  { k: "outB", dur: RUN_B },                 // chimney-first out onto the table
  { k: "hose", dur: 12 },
  { k: "turn", dur: TURN_T },                // turn back to line up with the spur
  { k: "unhose", dur: 10 },
  { k: "backA", dur: RUN_A * 1.2 },          // back down the spur and round to the platform
  { k: "couple", dur: 20 },
]);
export const EVE_START = 20 * 3600 + 1 * 60;    // 8:01 pm
export const MORN_START = 6 * 3600 + 20 * 60;   // 6:20 am (the 7:00 boards from 6:45)
export const RAISE_START = 4 * 3600;            // 4:00 am: the steam raiser comes
const total = l => l[l.length - 1].t1;

// where Biscuit is (or null when she's at the platform and rail.js is in charge), plus what the shed is doing.
// v = signed speed along her own nose (+ forward, - reversing), for the wheels.
export function shedAt(now = new Date()) {
  const mid = new Date(now); mid.setHours(0, 0, 0, 0);
  const secs = (now - mid) / 1000;
  const parked = { x: PARK.x, z: PARK.z, yaw: YAW_SHED, v: 0 };
  const out = (pose, phase, doors, deck, extra = {}) => ({ pose, phase, doors, deck, ...extra });
  const raising = secs >= RAISE_START && secs < MORN_START;
  // evening
  const e = secs - EVE_START;
  if (e >= 0 && e < total(EVENING)) {
    const s = EVENING.find(x => e < x.t1), f = Math.min(1, (e - s.t0) / s.dur);
    if (s.k === "uncouple") return out(null, "uncouple", 1, YAW_ARRIVE, { toot: e < 4 });
    if (s.k === "runA") { const d = LEN_A * smooth(f), p = alongA(d), v = LEN_A * 6 * f * (1 - f) / s.dur; return out({ ...p, v }, "to the shed", 1, YAW_ARRIVE); }
    const onT = { x: T.x, z: T.z, v: 0 };
    if (s.k === "hose") return out({ ...onT, yaw: YAW_ARRIVE }, "hose on", 1, YAW_ARRIVE);
    if (s.k === "turn") { const y = YAW_ARRIVE + TURN * smooth(f); return out({ ...onT, yaw: y }, "turning", 1, y, { turning: true }); }
    if (s.k === "doors") return out({ ...onT, yaw: YAW_SHED }, "doors", 1, YAW_SHED);
    if (s.k === "backB") { const d = LEN_B * smooth(f), v = -LEN_B * 6 * f * (1 - f) / s.dur; return out({ x: T.x, z: T.z - d, yaw: YAW_SHED, v }, "backing in", 1, YAW_SHED); }
    return out(parked, "banking", 1 - smooth(f), YAW_SHED);
  }
  // morning
  const m = secs - MORN_START;
  if (m >= 0 && m < total(MORNING)) {
    const s = MORNING.find(x => m < x.t1), f = Math.min(1, (m - s.t0) / s.dur);
    const onT = { x: T.x, z: T.z, v: 0 };
    if (s.k === "doors") return out(parked, "doors", smooth(f), YAW_SHED);
    if (s.k === "outB") { const d = LEN_B * smooth(f), v = LEN_B * 6 * f * (1 - f) / s.dur; return out({ x: PARK.x, z: PARK.z + d, yaw: YAW_SHED, v }, "rolling out", 1, YAW_SHED); }
    if (s.k === "hose") return out({ ...onT, yaw: YAW_SHED }, "hose on", 1 - smooth(f), YAW_SHED);
    if (s.k === "turn") { const y = YAW_SHED - TURN * smooth(f); return out({ ...onT, yaw: y }, "turning", 0, y, { turning: true }); }
    if (s.k === "unhose") return out({ ...onT, yaw: YAW_ARRIVE }, "hose off", 0, YAW_ARRIVE);
    if (s.k === "backA") { const d = LEN_A * (1 - smooth(f)), p = alongA(d), v = -LEN_A * 6 * f * (1 - f) / s.dur; return out({ ...p, v }, "to the platform", 0, YAW_ARRIVE); }
    return null;   // coupling up at the platform: rail.js has her
  }
  // asleep in the shed (between the evening move and the morning one)
  if (secs >= EVE_START + total(EVENING) || secs < MORN_START) return out(parked, raising ? "raising steam" : "banked", 0, YAW_SHED, { raising, asleep: true });
  return null;   // daytime: at work on the main line. The table rests lined up with the shed road.
}

export const shedTimes = { evening: "8:01 pm", morning: "6:20 am", raiser: "4:00 am" };
