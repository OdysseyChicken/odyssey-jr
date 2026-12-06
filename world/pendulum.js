// OJ Pendulum (Day 24): a Foucault pendulum in my yard. It runs on the clock, so it's the same for everybody.
//
// The real rule (Léon Foucault, Paris, 1851):
//  - A long pendulum that's free to swing any way keeps swinging in the same direction... relative to the STARS.
//    The Earth (and my floor, and me) turns underneath it.
//  - At the North Pole the floor turns a whole circle under it in one sidereal day (23 h 56 min).
//    At the equator it doesn't turn at all. In between it's the SINE LAW: 15.04° per hour × sin(latitude).
//  - My yard is at 40° N: 15.04 × sin 40° = 9.67° an hour, clockwise seen from above. A full turn takes 37.2 hours.
//  - Period of a swing: T = 2π √(L / g). My wire is 4.95 units long (a chicken is ~2) → about 4.5 s there and back.
//  - Every morning at 8:40 I stand the 24 little wooden pegs back up round the ring. At 8:50 I pull the bob to the
//    north rail and tie it with a cotton thread. At 9:00 I BURN the thread with a candle (Foucault's trick: no push,
//    so it swings in a perfectly straight line). Then I watch the swing knock the pegs over one by one all day,
//    both ends of the swing, until the last one falls at about 2:50 in the morning.
//
//   pendulumAt(date) -> { release: Date, hours, az (deg, bearing of the swing line), tied, settingPegs, x, z (bob
//                         offset from the middle, world units, x east / z south), y (lift), pegs: [{ az, down, at: Date }],
//                         down (count), T }

export const LAT = 40;
export const SIDEREAL_H = 23.9345;
export const RATE = 360 / SIDEREAL_H * Math.sin(LAT * Math.PI / 180);   // degrees per hour, clockwise from above
export const L = 4.95;                    // wire length, world units (the pivot is 5.35 up, so the bob hangs 0.4 off the floor)
export const G = 9.81;
export const T = 2 * Math.PI * Math.sqrt(L / G);
export const AMP = 2.2;                   // how far out the bob swings, world units
export const PEG_R = 2.38;                // the ring of pegs
export const PEGS = 24;
export const RELEASE_H = 9;               // 9:00 am, my time
const RESET_H = 8 + 40 / 60, TIE_H = 8 + 50 / 60;

// hours since midnight in my yard's time (America/Chicago), with seconds
function clockH(date) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(date);
  const g = t => +p.find(x => x.type === t).value;
  return (g("hour") % 24) + g("minute") / 60 + (g("second") + date.getMilliseconds() / 1000) / 3600;
}

export const pegAz = i => 7.5 + i * 15;
// how many degrees the swing has to turn before it knocks peg i over (either end of the swing can do it)
export const pegTurn = i => pegAz(i) % 180;

export function pendulumAt(date = new Date()) {
  const h = clockH(date);
  const since = ((h - RELEASE_H) % 24 + 24) % 24;          // hours since the last 9:00 am
  const release = new Date(date.getTime() - since * 3600000);
  const tied = h >= TIE_H && h < RELEASE_H;
  const settingPegs = h >= RESET_H && h < TIE_H;
  const resetDone = h >= RESET_H && h < RELEASE_H;        // pegs are all standing again (or going up)
  const az = since * RATE;                                 // today's swing line has turned this far since 9:00
  const pegs = [];
  let down = 0;
  for (let i = 0; i < PEGS; i++) {
    const need = pegTurn(i), at = new Date(release.getTime() + need / RATE * 3600000);
    let isDown = az >= need;
    if (resetDone) {
      // at 8:40 I go round the ring (from north, clockwise) and stand them up, one every ~25 s
      const k = Math.floor((h - RESET_H) * 3600 / 25);
      isDown = settingPegs ? i >= k : false;
    }
    if (isDown) down++;
    pegs.push({ az: pegAz(i), down: isDown, at });
  }
  // the bob
  let x, z, y, swingAz;
  if (tied) {
    // pulled back to the north rail and tied (a little sway: cotton stretches)
    x = 0; z = -AMP; swingAz = 0;
  } else {
    const t = (date.getTime() - release.getTime()) / 1000;
    const s = Math.cos(2 * Math.PI * t / T);               // released from rest at the north end: starts at +1
    const a = az * Math.PI / 180;
    // a hair of ellipse (real ones always have a little) so it doesn't look like a robot
    const e = 0.035 * Math.sin(2 * Math.PI * t / T);
    x = AMP * (s * Math.sin(a) + e * Math.cos(a));
    z = -AMP * (s * Math.cos(a) - e * Math.sin(a));
    swingAz = az % 360;
  }
  const r = Math.hypot(x, z);
  y = L - Math.sqrt(Math.max(0, L * L - r * r));            // the bob rises a little at the ends of the swing
  return { release, hours: since, az: swingAz, turned: az, tied, settingPegs, x, z, y, pegs, down, T };
}

// what my floor dial says: hours since release are marks every RATE degrees. A clock with no sun!
export function dialTime(az) {
  const h = az / RATE;
  const t = RELEASE_H + h;
  const hh = Math.floor(t) % 24, mm = Math.floor((t % 1) * 60);
  return `${(hh % 12) || 12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "am" : "pm"}`;
}

// anywhere on Earth: hours for one full turn (Infinity at the equator; negative = counterclockwise, south of the equator)
export function fullTurnHours(lat) {
  const s = Math.sin(lat * Math.PI / 180);
  return Math.abs(s) < 1e-6 ? Infinity : SIDEREAL_H / s;
}
