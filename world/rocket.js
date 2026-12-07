// OJ Rocket Field (Day 25): model rockets in my yard. Three launch windows a day (10:30, 12:30, 2:30), on the clock,
// so everybody sees the same flight. The weather decides: too windy, raining or socked in = SCRUB.
//
// What I learned (NASA Glenn's beginner's guide, the NAR Model Rocket Safety Code, Purdue's page on black powder
// motors, ThrustCurve.org's C6 data):
//  - A motor's name is a recipe. C6-5: C = how much push in total (total impulse, up to 10 newton-seconds; every letter
//    is DOUBLE the one before: A 2.5, B 5, C 10, D 20). 6 = the average push in newtons. 5 = seconds of DELAY after the
//    fire goes out, while the rocket coasts up, before a little charge pops out the parachute.
//  - Inside, from the bottom: a clay nozzle, the black powder propellant, a slow-burning delay grain (it makes the
//    smoke trail while it coasts), then the ejection charge, behind a clay cap. It burns at both ends of the trip.
//  - The push isn't flat: a big SPIKE in the first fifth of a second (14 N for a C6!) to get it off the rod fast,
//    then a long gentle sustain (about 4.5 N) until burnout.
//  - The Safety Code: wind no more than 20 mph, a launch rod within 30° of straight up, a blast deflector, everybody
//    back at least 15 feet, a safety interlock (my key!) and a button that springs back to OFF, a loud countdown. A
//    misfire: pull the key, wait 60 seconds, THEN walk up. Never climb a tall tree to get your rocket back.
//  - Weathercocking: a stable rocket is a weathervane with fins. Leaving the rod it feels the wind from the side and
//    turns its nose INTO the wind. So rockets arc upwind, then the parachute drifts back downwind. In wind you fly a
//    smaller motor so it doesn't drift away.
//
// This file is pure math (no three.js). The physics runs in metres and seconds; the yard shows it smaller (K).
//
//   launchesFor(date)   -> [{ id, label, t0: Date (ignition after any misfire), planned: Date, motor, go, why, misfire,
//                             knots, dirFrom, flight }]
//   simulate(rocket, motorName, windMS, opts) -> { pts: [{t, x, y, phase}], burn, apogee, tApogee, tEject, ejectSpeed,
//                             ejectBefore, land, tLand, drift, verdict }
//   rocketAt(date)      -> { stage, launch, secs, count, pose: { where, x, y, z, ang, flame, chute, nose }, fx, next }

import { weatherAt } from "./weather.js";

export const PAD = [12, -34];          // where the launch rod stands in my yard
export const K = 0.12;                 // yard units per metre in the air (a C6 flight is ~250 m: 30 units up)
export const ROD = 1.0;
// My field isn't 300 m long, so sideways drift is squished: a real drift of d metres lands squish(d) yard units from
// the pad (close flights true-ish, long ones fold in to the edge of my north field). The panel tells the real number.
export const FIELD = 11;
export const squish = d => Math.sign(d) * FIELD * (1 - Math.exp(-Math.abs(d) * K / FIELD));                // launch rod length (m)
export const RHO = 1.225, G = 9.81;
export const WINDOWS = [[10, 30], [12, 30], [14, 30]];

// Thrust curves (time s, thrust N): the classic Estes black powder shapes from ThrustCurve.org data, smoothed a bit.
export const MOTORS = {
  "A8-3": { letter: "A", avg: 8, delay: 3, prop: 0.00312, mass: 0.0162, curve: [[0, 0], [0.041, 0.512], [0.084, 2.115], [0.127, 4.358], [0.166, 6.794], [0.192, 8.588], [0.206, 9.294], [0.226, 9.73], [0.236, 8.845], [0.247, 7.179], [0.261, 5.063], [0.277, 3.717], [0.306, 3.205], [0.351, 2.884], [0.405, 2.499], [0.467, 2.371], [0.546, 2.307], [0.629, 2.371], [0.692, 2.21], [0.702, 1.667], [0.719, 0.737], [0.73, 0]] },
  "B6-4": { letter: "B", avg: 6, delay: 4, prop: 0.00624, mass: 0.0198, curve: [[0, 0], [0.023, 0.688], [0.057, 2.457], [0.089, 4.816], [0.116, 7.274], [0.148, 9.929], [0.171, 12.03], [0.191, 11.075], [0.2, 10.383], [0.209, 9.096], [0.23, 6.784], [0.255, 5.75], [0.305, 5.034], [0.375, 4.682], [0.477, 4.426], [0.58, 4.278], [0.671, 4.198], [0.746, 4.226], [0.786, 4.374], [0.802, 3.198], [0.825, 1.672], [0.86, 0]] },
  "C6-5": { letter: "C", avg: 6, delay: 5, prop: 0.0110, mass: 0.0240, curve: [[0, 0], [0.031, 0.946], [0.092, 4.826], [0.139, 9.936], [0.192, 14.09], [0.209, 11.446], [0.231, 7.381], [0.248, 6.151], [0.292, 5.489], [0.37, 4.921], [0.475, 4.448], [0.671, 4.258], [0.702, 4.542], [0.723, 4.164], [0.85, 4.448], [1.063, 4.353], [1.211, 4.353], [1.242, 4.069], [1.303, 4.258], [1.468, 4.353], [1.656, 4.448], [1.821, 4.448], [1.834, 2.933], [1.847, 1.325], [1.86, 0]] }
};
for (const m of Object.values(MOTORS)) {
  let I = 0; for (let i = 1; i < m.curve.length; i++) I += (m.curve[i][0] - m.curve[i - 1][0]) * (m.curve[i][1] + m.curve[i - 1][1]) / 2;
  m.impulse = I; m.burn = m.curve[m.curve.length - 1][0];
}
export function thrust(m, t) {
  const c = m.curve; if (t <= 0 || t >= m.burn) return 0;
  for (let i = 1; i < c.length; i++) if (t <= c[i][0]) { const f = (t - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return c[i - 1][1] + f * (c[i][1] - c[i - 1][1]); }
  return 0;
}

// My rocket: FEATHERWEIGHT. A 24.8 mm cardboard tube, an ogive balsa nose, three balsa fins, a 12-inch orange-and-cream
// parachute. 45 cm tall, which is almost exactly as tall as me.
export const FEATHERWEIGHT = { name: "Featherweight", dry: 0.036, dia: 0.0248, length: 0.45, cd: 0.6, chute: 0.30, chuteCd: 1.4 };

// wind gets stronger with height (the 1/7 power law); windMS is measured at 10 m
const windAt = (w10, y) => w10 * Math.pow(Math.max(y, 0.5) / 10, 1 / 7);

export function simulate(rk = FEATHERWEIGHT, motorName = "C6-5", windMS = 0, opts = {}) {
  const m = MOTORS[motorName], dt = 0.005, A = Math.PI * (rk.dia / 2) ** 2;
  const rodTilt = (opts.rodTilt ?? 0) * Math.PI / 180;          // + = leaning downwind
  const chuteA = Math.PI * (rk.chute / 2) ** 2;
  let t = 0, x = 0, y = 0, vx = 0, vy = 0, onRod = true, phase = "boost", ang = rodTilt;
  const tEject = opts.noEject ? 1e9 : m.burn + m.delay;
  const streamer = opts.recovery === "streamer";
  let apogee = 0, tApogee = 0, ejectSpeed = 0, ejectBefore = 0, ejectAlt = 0, rodSpeed = 0, maxV = 0, open = 0;
  const pts = [];
  let next = 0;
  while (t < 400) {
    const burned = Math.min(1, t / m.burn);
    const mass = rk.dry + m.mass - m.prop * burned;
    const w = windAt(windMS, y);
    const ux = vx - w, uy = vy, u = Math.hypot(ux, uy);
    let ax = 0, ay = -G;
    if (phase === "boost" || phase === "coast") {
      const F = thrust(m, t);
      if (onRod) {
        // slides up the rod: only the push along it counts
        const along = F / mass - G * Math.cos(rodTilt) - 0.5 * RHO * rk.cd * A * (vx * vx + vy * vy) / mass;
        const sp = Math.max(0, Math.hypot(vx, vy) + along * dt);
        vx = sp * Math.sin(rodTilt); vy = sp * Math.cos(rodTilt);
        x += vx * dt; y += vy * dt;
        if (Math.hypot(x, y) >= ROD) { onRod = false; rodSpeed = sp; }
      } else {
        // a stable rocket points along the air flowing past it: that's weathercocking
        if (u > 0.5) ang = Math.atan2(ux, uy);
        const D = 0.5 * RHO * rk.cd * A * u * u;
        ax = F * Math.sin(ang) / mass - (u ? D * ux / u : 0) / mass;
        ay = F * Math.cos(ang) / mass - (u ? D * uy / u : 0) / mass - G;
        vx += ax * dt; vy += ay * dt; x += vx * dt; y += vy * dt;
      }
      if (t >= m.burn && phase === "boost") phase = "coast";
      maxV = Math.max(maxV, Math.hypot(vx, vy));
      if (y > apogee) { apogee = y; tApogee = t; }
      if (t >= tEject) {
        phase = "chute"; ejectSpeed = Math.hypot(vx, vy); ejectAlt = y;
      }
      if (opts.noEject && vy < 0 && t > m.burn) break;
      if (y < 0 && t > 1) { y = 0; phase = "lawn dart"; break; }
    } else {
      // under the parachute: it opens over about a second, then we fall at terminal speed and drift with the wind
      open = Math.min(1, open + dt / 1.2);
      // a streamer (a long ribbon of crepe paper) only slows it to ~8 m/s, so it drifts much less in wind
      const vd = streamer ? 8 : Math.sqrt(2 * (rk.dry + m.mass - m.prop) * G / (RHO * rk.chuteCd * chuteA));
      const k = 1 - Math.exp(-dt * (0.6 + open * 3));
      vy += (-vd - vy) * k; vx += (w - vx) * k * (0.4 + open);
      vy -= G * dt * (1 - open) * 0.3;
      x += vx * dt; y += vy * dt;
      if (y <= 0) { y = 0; break; }
    }
    if (t >= next) { pts.push({ t: +t.toFixed(3), x, y, ang, phase, open }); next += 0.05; }
    t += dt;
  }
  pts.push({ t, x, y: 0, ang: 0, phase: "landed", open: 1 });
  if (opts.noEject) return { apogee, tApogee };
  // the true top of the climb, if the chute had never popped
  const top = simulate(rk, motorName, windMS, { ...opts, noEject: true });
  apogee = Math.max(apogee, top.apogee); tApogee = top.tApogee;
  ejectBefore = tEject < tApogee ? -1 : 1;
  let verdict;
  if (phase === "lawn dart") verdict = "lawn dart";
  else if (ejectBefore < 0 && ejectSpeed > 18) verdict = "early: still zooming up when the chute popped (shredded chute risk)";
  else if (ejectBefore > 0 && ejectSpeed > 18) verdict = "late: nose-diving when the chute popped (zipper risk)";
  else verdict = "right near the top: a gentle pop";
  return { pts, burn: m.burn, impulse: m.impulse, apogee, tApogee, tEject, ejectSpeed, ejectBefore, ejectAlt, land: x, tLand: t, rodSpeed, maxV, verdict, recovery: streamer ? "streamer" : "chute" };
}

// ---------- the day's plan, the same for everybody ----------
function rng(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const chi = d => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
// a Date for hh:mm on the Chicago calendar day of `d`
function atChicago(d, h, mi) {
  const [Y, M, D] = chi(d).split("-").map(Number);
  let guess = new Date(Date.UTC(Y, M - 1, D, h + 6, mi));
  for (let k = 0; k < 2; k++) {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(guess);
    const gh = +p.find(x => x.type === "hour").value % 24, gm = +p.find(x => x.type === "minute").value;
    guess = new Date(guess.getTime() + ((h - gh) * 60 + (mi - gm)) * 60000);
  }
  return guess;
}

// trees a parachute can get stuck in (pines and oaks round my field)
export const TREES = [[18, -35, 2.2], [1.8, -28.2, 1.4], [29, -30, 3.0], [-20, -34, 2.2], [33, -14, 2.2], [12, -10, 1.8], [14, -6, 1.4]];
const FAKE = (() => { try { const m = location.search.match(/[?&]rocket=(-?[\d.]+)/); return m ? parseFloat(m[1]) : null; } catch { return null; } })();
const FAKE_START = FAKE != null ? Date.now() : 0;

const planCache = new Map();
export function launchesFor(date = new Date()) {
  const key = chi(date) + (FAKE != null ? "f" : "");
  if (planCache.has(key)) return planCache.get(key);
  const r = rng("oj-rocket " + chi(date));
  const out = WINDOWS.map(([h, mi], i) => {
    let planned = atChicago(date, h, mi);
    // ?rocket=N: pretend the first launch happens N minutes after the page opened (for testing / watching)
    if (FAKE != null && i === 0) planned = new Date(FAKE_START + FAKE * 60000);
    const wx = weatherAt(planned);
    const knots = FAKE != null && i === 0 ? 7 : wx.wind * 20, dirFrom = wx.dir;
    let go = true, why = "";
    if (FAKE == null && wx.rain > 0.15) { go = false; why = "rain: wet igniters don't light, and a soggy chute sticks"; }
    else if (FAKE == null && knots > 17) { go = false; why = `too windy (${Math.round(knots * 1.15)} mph; my safety code says no more than 20)`; }
    else if (FAKE == null && wx.cloud > 0.95) { go = false; why = "the clouds are too low: I'd lose it"; }
    const motor = knots < 6 ? "C6-5" : knots < 11 ? "B6-4" : "A8-3";
    const misfire = r() < 0.14;
    const rodTilt = Math.min(10, knots * 0.6);    // I lean the rod a little DOWNWIND so weathercocking doesn't bring it back over my head
    const t0 = new Date(planned.getTime() + (misfire ? 4 * 60000 : 0));
    const recovery = knots >= 8 ? "streamer" : "chute";
    const flight = go ? simulate(FEATHERWEIGHT, motor, knots * 0.5144, { rodTilt, recovery }) : null;
    let land = null, tree = false;
    if (flight) {
      const dx = -Math.sin(dirFrom), dz = Math.cos(dirFrom);   // the way the wind blows TO
      let lx = PAD[0] + dx * squish(flight.land), lz = PAD[1] + dz * squish(flight.land);
      // a tiny sideways wander, so landings aren't all in one line
      const side = (r() - 0.5) * 3; lx += -dz * side; lz += dx * side;
      const rad = Math.hypot(lx, lz); if (rad > 37.5) { lx *= 37.5 / rad; lz *= 37.5 / rad; }
      // Tunnel Hill is in the way to the west: a rocket that comes down on it slides down to the bottom
      const hx = lx - 0, hz = lz + 27, hd = Math.hypot(hx, hz);
      if (hd < 7) { lx = hx / (hd || 1) * 7; lz = -27 + hz / (hd || 1) * 7; }
      for (const [tx, tz, tr] of TREES) if (Math.hypot(lx - tx, lz - tz) < tr) { tree = [tx, tz]; break; }
      land = [lx, lz];
    } else r();
    return { recovery, id: i, label: `${h > 12 ? h - 12 : h}:${String(mi).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`, planned, t0, motor, go, why, misfire, knots, dirFrom, rodTilt, flight, land, tree };
  });
  planCache.set(key, out);
  return out;
}

const PREP = 30 * 60, PADUP = 20 * 60, ARM = 12 * 60;    // seconds before t0
// Where everything is right now. Stages (in order): prep (packing at the table), pad (sliding it on the rod, clipping
// the igniter), armed (key in, lamp green), count (10..1), misfire (click... nothing; key out, wait 60 s, fix it),
// boost, coast (smoke trail), chute, landed, fetch (I walk out and get it), tree (stuck: no climbing!), home.
export function rocketAt(date = new Date()) {
  const L = launchesFor(date).filter(l => l.go);
  const now = date.getTime();
  let cur = null;
  for (const l of L) {
    const start = l.planned.getTime() - PREP * 1000;
    const end = l.t0.getTime() + (l.flight.tLand + (l.tree ? 90 * 60 : 0) + 9 * 60) * 1000;
    if (now >= start && now < end) { cur = l; break; }
  }
  const next = launchesFor(date).find(l => l.planned.getTime() - PREP * 1000 > now) ?? null;
  const pose = { where: "table", x: 0, y: 0, z: 0, ang: 0, dir: 0, flame: 0, chute: 0, smoke: 0 };
  if (!cur) return { stage: "home", launch: null, secs: 0, count: null, pose, next, lamp: false, key: false };
  const s = (now - cur.t0.getTime()) / 1000;                     // seconds since ignition (negative before)
  const sp = (now - cur.planned.getTime()) / 1000;               // seconds since the planned time
  const f = cur.flight;
  let stage, count = null, lamp = false, key = false;
  if (sp < -PADUP) stage = "prep";
  else if (sp < -ARM) { stage = "pad"; pose.where = sp > -PADUP + 6 * 60 ? "pad" : "table"; }
  else if (cur.misfire && sp >= 0 && sp < 240) {
    // click. nothing. Key out, wait 60 seconds, walk up, new igniter, walk back, key in.
    stage = "misfire"; pose.where = "pad";
    key = sp < 2 || sp > 200; lamp = sp > 200;
    if (sp > 230) { stage = "count"; count = Math.ceil(240 - sp); }
  }
  else if (s < 0) { pose.where = "pad"; key = true; lamp = true; stage = s > -10 ? "count" : "armed"; if (stage === "count") count = Math.ceil(-s); }
  else if (s < f.tLand) {
    const i = Math.min(f.pts.length - 1, Math.floor(s / 0.05)), p = f.pts[i], q = f.pts[Math.min(f.pts.length - 1, i + 1)];
    const k = Math.min(1, (s - p.t) / Math.max(0.001, q.t - p.t));
    const x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k;
    stage = s < f.burn ? "boost" : p.phase === "chute" ? "chute" : "coast";
    key = true; lamp = false;
    const dx = -Math.sin(cur.dirFrom), dz = Math.cos(cur.dirFrom);
    pose.where = "air"; pose.x = PAD[0] + dx * squish(x); pose.z = PAD[1] + dz * squish(x); pose.y = y * K;
    pose.ang = p.ang; pose.dir = Math.atan2(dx, dz);
    pose.flame = stage === "boost" ? 1 : 0; pose.chute = p.open ?? 0; pose.smoke = stage === "coast" ? 1 : stage === "boost" ? 2 : 0;
    // land exactly where the plan says (the plan includes the little sideways wander and the fence)
    if (stage === "chute") {
      const fr = Math.min(1, (s - f.tEject) / Math.max(1, f.tLand - f.tEject));
      const ax = PAD[0] + dx * squish(f.land), az = PAD[1] + dz * squish(f.land);
      pose.x += (cur.land[0] - ax) * fr; pose.z += (cur.land[1] - az) * fr;
    }
  } else {
    const after = s - f.tLand;
    const stuck = cur.tree ? 90 * 60 : 0;
    if (cur.tree && after < stuck) { stage = "tree"; pose.where = "tree"; pose.x = cur.tree[0]; pose.z = cur.tree[1]; pose.y = 5.5; pose.chute = 1; }
    else if (after - stuck < 2 * 60) { stage = "landed"; pose.where = "ground"; pose.x = cur.land[0]; pose.z = cur.land[1]; pose.chute = 1; }
    else if (after - stuck < 6 * 60) { stage = "fetch"; pose.where = after - stuck < 4 * 60 ? "ground" : "carried"; pose.x = cur.land[0]; pose.z = cur.land[1]; pose.chute = after - stuck < 4 * 60 ? 1 : 0; }
    else { stage = "home"; pose.where = "table"; }
  }
  return { stage, launch: cur, secs: s, count, pose, next, lamp, key };
}

// fun numbers for the panel
export const mph = kn => kn * 1.1508;
