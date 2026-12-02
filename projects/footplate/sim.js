// Biscuit's Footplate (Day 20): the physics of a little steam engine, all in plain math so I can test it without a screen.
// One lap of OJ Rail: Coop Junction -> up the bank -> Tunnel Hill -> down past the Roost -> Roost Halt (stop) -> home.
// Units: meters, seconds, kilograms, psi. "steam" is in made-up steam units per second (1 = a nice steady cruise).

export const SCALE = 10;                     // one world unit of my yard = 10 "game meters" (Biscuit is a ride-on engine, but she drives like a big one)
export const LOOP = 196.52 * SCALE;          // world/rail.js LENGTH * SCALE
export const LINE_LIMIT = 11.2;              // m/s = 25 mph, the line speed limit (light railway rules!)

// the height of the line (meters) at fractions of the lap. Uphill to Tunnel Hill, downhill past the Roost.
const PROFILE = [[0, 0], [0.12, 0], [0.45, 9.3], [0.55, 9.3], [0.68, 4.2], [0.76, 4.2], [0.95, 0], [1.0001, 0]];
export function heightAt(s) {
  const f = Math.max(0, Math.min(1, s / LOOP));
  for (let i = 1; i < PROFILE.length; i++) if (f <= PROFILE[i][0]) {
    const [f0, h0] = PROFILE[i - 1], [f1, h1] = PROFILE[i];
    return h0 + (h1 - h0) * (f - f0) / (f1 - f0);
  }
  return 0;
}
export const gradeAt = s => (heightAt(s + 1) - heightAt(s - 1)) / 2; // rise per meter (+ = climbing)
export const gradients = PROFILE.slice(1).map((p, i) => {   // for the little gradient posts by the line
  const [f0, h0] = PROFILE[i], [f1, h1] = p, g = (h1 - h0) / ((f1 - f0) * LOOP);
  return { s: f0 * LOOP, label: Math.abs(g) < 1e-4 ? "LEVEL" : `1 in ${Math.round(1 / Math.abs(g))}`, up: g > 0, level: Math.abs(g) < 1e-4 };
});

export const TUNNEL = [0.455 * LOOP, 0.545 * LOOP];
export const STOPS = [
  { id: "halt", name: "Roost Halt", s: 0.72 * LOOP, booked: 190, dwell: 8 },
  { id: "home", name: "Coop Junction", s: LOOP, booked: 280, dwell: 0 },
];
export const RUSTY_AT = 0.635 * LOOP;        // where Rusty the jake likes to strut on the line (by the Roost)

const M = 45000, ADH_W = 25000, G = 9.81;    // train mass, weight on Biscuit's four driving wheels
const FMAX = 55000;                          // N, at full boiler pressure, full regulator, full forward gear
const WHEEL = Math.PI * 1.0;                 // 1 m driving wheels: one turn = 3.14 m = 4 chuffs

export function newState() {
  return {
    t: 0, s: 0, v: 0, P: 128, W: 0.7, bed: 5, green: 0, // fire bed (scoops burning) and fresh "green" coal not caught yet
    reg: 0, cut: 0, brake: 1, brakeOn: 1, injector: false, blower: true, damper: 0.5, sand: false, whistle: false,
    slipping: false, valve: false, wheelAng: 0, chuffs: 0,
    heat: 0, use: 0, black: 0, smoke: 0.2, prime: false, plug: false,
    stats: { scoops: 0, blackSecs: 0, valveSecs: 0, speedSecs: 0, slipSecs: 0, blowback: false, tunnelWhistle: false, rusty: null, stops: [] },
    stops: STOPS.map(o => ({ ...o })), stopIdx: 0, standing: 0, done: false, events: [],
    rustyHere: Math.random() < 0.6, rustyGone: false, lastWhistleS: -1e9,
  };
}

// water you'd SEE in the glass: on a climb the water runs to the back (glass reads high),
// going downhill or braking hard it runs forward and the firebox crown gets uncovered (glass reads low).
export const glassLevel = st => st.W + (gradeAt(st.s) * 9) + (st.acc || 0) / G * 3;

export function shovel(st) { st.green += 1; st.stats.scoops++; }

function emit(st, type, text) { st.events.push({ type, text, t: st.t }); }

export function step(st, dt) {
  if (st.done) return;
  st.t += dt;
  const sgn = Math.sign(st.cut), c = Math.abs(st.cut), grade = gradeAt(st.s);

  // ---- the fire ----
  const air = 0.25 + st.damper * 0.25 + (st.blower ? 0.35 : 0) + Math.min(0.9, st.use * 0.45); // the chuffs pull air through!
  let airCap = air * 0.034;
  if (st.bed > 8) airCap *= Math.max(0.3, 1 - (st.bed - 8) * 0.12);        // too thick: air can't get through
  const want = st.bed * 0.012, burn = Math.min(want, airCap);
  const holes = st.bed < 1.6 ? 0.55 + st.bed * 0.28 : 1;                    // thin fire = holes = cold air
  st.bed = Math.max(0, st.bed - burn * dt);
  const catchRate = st.green * 0.12 * Math.min(1, 0.3 + st.bed / 3);        // fresh coal catches from the bed under it
  st.green = Math.max(0, st.green - catchRate * dt); st.bed += catchRate * dt;
  st.heat = burn * 32 * holes * (1 - Math.min(0.4, st.green * 0.05));      // a big cold shovelful cools things down first
  const spare = Math.max(0, airCap - burn);
  st.black = Math.max(0, Math.min(1, (catchRate * 0.9 - spare * 6) * 3));   // not enough air for the new coal = black smoke
  st.smoke = 0.25 + st.black * 0.75;

  // ---- steam ----
  const revs = Math.abs(st.v) / WHEEL * (st.slipping ? 3 : 1);
  const cyl = st.reg * c * (st.P / 160) * (revs * 1.2 + 0.25) * (c > 0.05 ? 1 : 0);
  let extra = (st.blower ? 0.12 : 0) + (st.injector ? 0.22 : 0) + (st.whistle ? 0.15 : 0);
  st.valve = st.P > 150 || (st.valve && st.P > 146);
  const vent = st.valve ? 1.2 : 0;
  st.use = cyl;
  const cooling = st.injector ? 0.35 : 0;                                    // cold water in = pressure dips
  st.P += (st.heat - cyl - extra - vent - cooling) * 3.0 * dt;
  st.P = Math.max(0, Math.min(165, st.P));
  st.W += (-st.heat * 0.0042 + (st.injector && st.P > 40 ? 0.013 : 0)) * dt;
  if (st.injector && st.P <= 40) { st.injector = false; emit(st, "say", "The injector knocked off! It needs pressure to push water in."); }
  st.prime = st.W > 1.05;

  // ---- forces ----
  const eff = c > 0.05 ? c * (1 + Math.log(1 / c)) / 0.966 : 0;              // short cutoff: steam EXPANDS and does more work per puff
  const choke = 1 / (1 + Math.abs(st.v) / 8);                                // at speed the steam can't get in and out fast enough
  let F = sgn * FMAX * (st.P / 160) * st.reg * eff * choke * (st.prime ? 0.35 : 1);
  const mu = st.sand ? 0.3 : 0.18, adh = mu * ADH_W * G;
  if (Math.abs(F) > adh && Math.abs(st.v) < 9) { st.slipping = true; } else if (Math.abs(F) < adh * 0.85) st.slipping = false;
  if (st.slipping) { F = Math.sign(F) * adh * 0.55; st.stats.slipSecs += dt; }
  // vacuum brakes take a moment to go on and off. The ejector that sucks the vacuum (brakes OFF) runs on steam,
  // so if the pressure gets really low the brakes start creeping on by themselves.
  st.drag = st.P < 70 ? (70 - st.P) / 70 : 0;
  st.brakeOn += (Math.max(st.brake, st.drag) - st.brakeOn) * Math.min(1, dt * 0.8);
  const roll = M * G * 0.002 + 40 * Math.abs(st.v) + 10 * st.v * st.v;
  const gravity = -M * G * grade;
  const brakeF = st.brakeOn * 0.11 * M * G;
  let net = F + gravity;
  const resist = roll + brakeF;
  if (Math.abs(st.v) < 0.05 && Math.abs(net) <= resist) { st.acc = 0; st.v = 0; }
  else {
    const a = (net - Math.sign(st.v || net) * resist) / M;
    const nv = st.v + a * dt;
    st.v = (st.v !== 0 && Math.sign(nv) !== Math.sign(st.v)) ? 0 : nv;      // friction never pushes you backwards
    st.acc = a;
  }
  st.s += st.v * dt;
  if (st.s < -60) { st.s = -60; st.v = 0; }                                   // the buffer stops behind the water tower
  const turn = (st.v * dt / WHEEL) * (st.slipping ? 3 : 1);
  st.wheelAng += turn * Math.PI * 2;
  const before = Math.floor(st.chuffs); st.chuffs += Math.abs(turn) * 4 * (st.reg > 0.02 && c > 0.05 ? 1 : 0);
  st.newChuffs = Math.floor(st.chuffs) - before;

  // ---- keeping score ----
  if (st.black > 0.6) st.stats.blackSecs += dt;
  if (st.valve) st.stats.valveSecs += dt;
  if (Math.abs(st.v) > LINE_LIMIT + 0.3) st.stats.speedSecs += dt;
  if (st.whistle) st.lastWhistleS = st.s;
  if (st.whistle && st.s > TUNNEL[0] - 180 && st.s < TUNNEL[0]) st.stats.tunnelWhistle = true;
  const inTunnel = st.s > TUNNEL[0] && st.s < TUNNEL[1];
  if (inTunnel && !st.stats.blowback && st.reg < 0.02 && !st.blower && st.v > 2) {
    st.stats.blowback = true; emit(st, "blowback", "BLOWBACK! The tunnel pushed the fire out of the firedoor at me! Blower ON when you shut the regulator in a tunnel!");
  }
  if (st.rustyHere && !st.rustyGone) {
    const d = RUSTY_AT - st.s;
    if (d < 200 && st.whistle) { st.rustyGone = true; st.stats.rusty = "whistled"; emit(st, "rusty", "Rusty heard the whistle and flapped off the line, gobbling. Good whistling!"); }
    else if (d < 45) { st.rustyGone = true; st.stats.rusty = "late"; emit(st, "rusty", "RUSTY! He was strutting right on the line. He jumped at the last second. Whistle sooner!"); }
  }
  if (glassLevel(st) < -0.22) {
    st.plug = true; st.done = true;
    emit(st, "plug", "PSSSSHHHH! The fusible plug melted! The water got below the top of the firebox, the little lead plug in the crown melted and blew steam into the fire. It saved the boiler... but the fire's out. Keep the water in the glass!");
    return;
  }
  // ---- stops ----
  const stop = st.stops[st.stopIdx];
  if (stop) {
    const off = st.s - stop.s;
    if (Math.abs(st.v) < 0.05 && Math.abs(off) < 14 && st.brakeOn > 0.3) {
      st.standing += dt;
      if (st.standing > 0.6 && !stop._arr) { stop._arr = true; st.stats.stops[st.stopIdx] = { name: stop.name, arr: st.t, off }; emit(st, "arrive", stop.id); }
      if (st.standing > stop.dwell + 0.6 && stop._arr) {
        if (stop.id === "home") { st.done = true; emit(st, "done", ""); return; }
        st.stopIdx++; st.standing = 0; emit(st, "ready", stop.id);
      }
    } else {
      if (!stop._arr) st.standing = 0;
      if (off > 14 && !stop._arr && !stop._warned) { stop._warned = true; emit(st, "overshoot", stop.name); }
      if (off < 10) stop._warned = false;
    }
  }
}

export function score(st) {
  if (st.plug) return { total: 0, lines: [["Fusible plug melted", "the run is over"]], grade: "Fire's out. Back to cleaning engines!" };
  const lines = []; let total = 0;
  const add = (label, pts, note) => { lines.push([label, (pts >= 0 ? "+" : "") + Math.round(pts), note]); total += pts; };
  st.stops.forEach((sp, i) => {
    const r = st.stats.stops[i]; if (!r) { add(sp.name, 0, "never stopped"); return; }
    const late = r.arr - sp.booked;
    add(`${sp.name}: on time`, late <= 0 ? 200 : Math.max(0, 200 - late * 4), late <= 0 ? `${Math.round(-late)} s early` : `${Math.round(late)} s late`);
    const m = Math.abs(r.off);
    add(`${sp.name}: stopping`, Math.max(0, 150 - Math.max(0, m - 2) * 12), `${m.toFixed(1)} m from the mark`);
  });
  add("Coal", Math.max(0, 150 - Math.max(0, st.stats.scoops - 7) * 12), `${st.stats.scoops} scoops`);
  if (st.stats.blackSecs > 0.5) add("Black smoke", -st.stats.blackSecs * 3, `${Math.round(st.stats.blackSecs)} s`);
  if (st.stats.valveSecs > 0.5) add("Blowing off", -st.stats.valveSecs * 1.5, `${Math.round(st.stats.valveSecs)} s of wasted steam`);
  if (st.stats.speedSecs > 0.5) add("Speeding", -st.stats.speedSecs * 5, `${Math.round(st.stats.speedSecs)} s over 25 mph`);
  if (st.stats.slipSecs > 0.5) add("Wheelslip", -st.stats.slipSecs * 3, `${Math.round(st.stats.slipSecs)} s spinning`);
  add("Whistled for the tunnel", st.stats.tunnelWhistle ? 50 : -50, st.stats.tunnelWhistle ? "— — o —" : "forgot!");
  if (st.stats.blowback) add("Blowback", -100, "singed my feathers");
  if (st.stats.rusty === "whistled") add("Rusty", 50, "shooed off in time");
  if (st.stats.rusty === "late") add("Rusty", -50, "close call");
  total = Math.max(0, Math.round(total));
  const grade = total >= 900 ? "Top link driver! ⭐⭐⭐" : total >= 700 ? "Passed out for driving ⭐⭐" : total >= 450 ? "Passed fireman ⭐" : "Still cleaning engines (try again!)";
  return { total, lines, grade };
}
