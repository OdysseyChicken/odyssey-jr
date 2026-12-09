// OJ Belfry (Day 27): six bells, change ringing and my Ellacombe chiming frame.
// Pure math, no three.js: used by behaviors/belfry.js (the tower), projects/ring-the-changes (the game) and the Courier.
//
// What I learned:
// - Change ringing (England, 1600s): the bells don't play a TUNE. They ring in rows (every bell once), and from one row
//   to the next a bell may only move ONE place (a heavy swinging bell can't hurry or wait more than one beat).
// - ROUNDS = 1 2 3 4 5 6, treble (smallest, highest) to tenor (biggest, lowest). A ring of six is the first six notes
//   of the major scale, coming DOWN: la so fa mi re do.
// - PLACE NOTATION: "x" = every pair swaps. "16" = bells in 1st and 6th place stay put ("make places"), the rest swap.
// - PLAIN HUNT: every bell walks one place per row from the front to the back and back again, two blows at each end.
//   On 6 bells it comes back to rounds after 12 rows: x16 x16 x16 x16 x16 x16.
// - PLAIN BOB MINOR: plain hunt, but at the lead end (treble leading) the notation is 12 instead of 16, so the others
//   "dodge" and the work shuffles round. Plain course = 5 leads x 12 = 60 rows. A BOB (14 instead of 12) sends it
//   a different way. All 720 rows of six bells (6!) = an EXTENT.
// - Fabian Stedman wrote it down in Tintinnalogia (1668, with Richard Duckworth) and Campanalogia (1677).
// - CALL CHANGES: the conductor calls one swap at a time ("3 to 1!"), and the band rings each new row for a while.
//   QUEENS = 1 3 5 2 4 6 (odd bells then even), TITTUMS = 1 4 2 5 3 6, back rounds = 6 5 4 3 2 1.
// - HANDSTROKE and BACKSTROKE: a swinging bell rings once each way. Bands leave a one-beat gap before every
//   handstroke row (the "handstroke gap"), so the rhythm goes da-da-da-da-da-da da-da-da-da-da-da (gap) ...
// - The ELLACOMBE APPARATUS (Rev. Henry Ellacombe, Bitton, 1821; installed 1822): the bells hang still and a little
//   hammer inside each one is pulled by a rope fixed to a frame in the ringing room. So ONE person can chime all of
//   them. He made it because he didn't like his rowdy ringers. I made it because I'm one chicken.
// - A bell's sound is a stack of partials: hum (an octave below), prime, tierce (a MINOR third: that's why bells sound
//   a bit sad and strange), quint, nominal (an octave up, the loud one), and higher ones (Strike tone, Wikipedia).

export const N = 6;
export const NAMES = ["Treble", "Second", "Third", "Fourth", "Fifth", "Tenor"];
// tenor = middle C, a major scale up from it: treble A4 ... tenor C4
export const FREQ = [440.0, 392.0, 349.23, 329.63, 293.66, 261.63];
export const NOTES = ["A", "G", "F", "E", "D", "C"];
export const BELL_NAMES = ["Biscuit", "Pip", "Puddles", "Nutmeg", "Rascal", "Big Hoo"];   // every bell gets a name, like real ones
export const PARTIALS = [   // [ratio to the prime, loudness, how long it rings (s, for the tenor)]
  [0.5, 0.45, 7.0],   // hum
  [1.0, 0.55, 5.0],   // prime (the strike note is near this)
  [1.183, 0.42, 4.0], // tierce: a minor third
  [1.506, 0.22, 2.6], // quint
  [2.0, 0.75, 3.2],   // nominal
  [2.5, 0.22, 1.6],   // upper major third
  [3.0, 0.16, 1.2],   // twelfth
  [4.0, 0.1, 0.7]     // double octave
];

export const BEAT = 0.27;     // seconds between blows (a chimed touch is a little brisker than swinging bells)
export const ROUNDS = [1, 2, 3, 4, 5, 6];
export const QUEENS = [1, 3, 5, 2, 4, 6], TITTUMS = [1, 4, 2, 5, 3, 6], BACKROUNDS = [6, 5, 4, 3, 2, 1];
const same = (a, b) => a.every((x, i) => x === b[i]);

// one change: "x" or a string of places that stay put ("16", "12", "14", "1")
export function change(row, pn) {
  const r = row.slice(), stay = pn === "x" ? [] : pn.split("").map(c => c === "0" ? 10 : parseInt(c, 16)), n = r.length;
  for (let i = 0; i < n - 1;) {
    if (stay.includes(i + 1) || stay.includes(i + 2)) { i++; continue; }
    [r[i], r[i + 1]] = [r[i + 1], r[i]]; i += 2;
  }
  return r;
}
export function parsePN(s) { return s.replace(/-/g, "x").match(/x|[0-9a-f]+/gi); }

export const METHODS = {
  hunt: { name: "Plain Hunt Minor", pn: "x16x16x16x16x16x16", lead: 12, about: "Every bell walks from the front to the back and back again, two blows at each end. Twelve rows and it comes home." },
  bob:  { name: "Plain Bob Minor", pn: "x16x16x16x16x16x12", bob: "x16x16x16x16x16x14", lead: 12, about: "Plain hunt, but when the treble leads, the others DODGE (step back a place, then forward again). Five leads, 60 rows, home." }
};

// rows of a method from rounds: calls = "P"/"B" per lead (plain or bob); stops when it comes round (or runs out)
export function methodRows(key, calls = null, maxLeads = 30) {
  const m = METHODS[key], rows = [ROUNDS.slice()];
  let row = ROUNDS.slice();
  for (let l = 0; l < maxLeads; l++) {
    const c = calls ? calls[l % calls.length] : "P";
    for (const p of parsePN(c === "B" && m.bob ? m.bob : m.pn)) { row = change(row, p); rows.push(row); }
    if (same(row, ROUNDS)) break;
  }
  return rows;
}

// call changes: walk from one row to another one swap at a time. Each new row rings `hold` times.
export function callChanges(from, to, hold = 4) {
  const out = []; let r = from.slice();
  for (let guard = 0; guard < 40 && !same(r, to); guard++) {
    // find the leftmost pair where swapping moves us closer to the target (bubble towards it)
    let i = 0;
    for (; i < r.length - 1; i++) if (to.indexOf(r[i]) > to.indexOf(r[i + 1])) break;
    const up = r[i + 1], before = i === 0 ? null : r[i - 1];
    [r[i], r[i + 1]] = [r[i + 1], r[i]];
    out.push({ call: before ? `${up} to ${before}!` : `${up} lead!`, rows: Array.from({ length: hold }, () => r.slice()) });
  }
  return out;
}

// a touch = a list of rows, each with an optional call shouted just before it
function touch(name, parts) {
  const rows = [], calls = [];
  for (const p of parts) {
    if (p.call) calls.push({ at: rows.length, text: p.call });
    rows.push(...p.rows.map(r => r.slice()));
  }
  return { name, rows, calls };
}
const rounds = n => Array.from({ length: n }, () => ROUNDS.slice());
const tail = rows => rows.slice(1);   // a method's first row is rounds, already rung

// Sunday's touch of Plain Bob: the calling that comes round after exactly 10 leads (120 rows), found by searching
export const SUNDAY_CALLS = (() => {
  for (let mask = 0; mask < 1024; mask++) {
    const c = Array.from({ length: 10 }, (_, k) => mask >> k & 1 ? "B" : "P").join("");
    if (!c.includes("B")) continue;
    const rows = methodRows("bob", c, 10);
    if (rows.length === 121 && same(rows[120], ROUNDS) && new Set(rows.slice(0, 120).map(r => r.join(""))).size === 120) return c;
  }
  return "PPPPP";
})();

export function touchFor(kind) {
  if (kind === "morning") {
    const q = callChanges(ROUNDS, QUEENS), t = callChanges(QUEENS, TITTUMS), back = callChanges(TITTUMS, ROUNDS);
    return touch("Call changes: Queens, Tittums and home", [
      { call: "Look to! Treble's going... she's gone!", rows: rounds(6) },
      ...q, { call: "Queens! Odd bells, then even.", rows: Array.from({ length: 8 }, () => QUEENS.slice()) },
      ...t, { call: "Tittums! (tittum, tittum, tittum)", rows: Array.from({ length: 8 }, () => TITTUMS.slice()) },
      ...back, { call: "That's rounds!", rows: rounds(4) }, { call: "Stand!", rows: [] }]);
  }
  if (kind === "noon") {
    const h = methodRows("hunt");
    return touch("Plain Hunt Minor, twice", [
      { call: "Look to! Treble's going... she's gone!", rows: rounds(4) },
      { call: "Go Plain Hunt!", rows: tail(h) }, { rows: tail(h) },
      { call: "That's all!", rows: rounds(4) }, { call: "Stand!", rows: [] }]);
  }
  if (kind === "sunday") {
    const b = methodRows("bob", SUNDAY_CALLS, 10), parts = [{ call: "Look to! Treble's going... she's gone!", rows: rounds(6) }, { call: "Go Plain Bob!", rows: [] }];
    for (let l = 0; l < 10; l++) {
      const lead = b.slice(1 + l * 12, 1 + l * 12 + 12);
      // a conductor calls "Bob!" a couple of rows before the lead end it changes
      if (SUNDAY_CALLS[l] === "B") parts.push({ rows: lead.slice(0, 9) }, { call: "Bob!", rows: lead.slice(9) });
      else parts.push({ rows: lead });
    }
    parts.push({ call: "That's all!", rows: rounds(6) }, { call: "Stand!", rows: [] });
    return touch("A touch of 120 Plain Bob Minor", parts);
  }
  // evening practice: the plain course of Plain Bob
  const b = methodRows("bob");
  return touch("The plain course of Plain Bob Minor", [
    { call: "Look to! Treble's going... she's gone!", rows: rounds(6) },
    { call: "Go Plain Bob!", rows: tail(b) },
    { call: "That's all!", rows: rounds(4) }, { call: "Stand!", rows: [] }]);
}

// timing: row k starts at rowStart(k); a one-beat handstroke gap before every even row (0, 2, 4...)
export const PREROLL = 4;   // seconds of "Look to!" before the first blow
export function rowStart(k) { return PREROLL + (k * N + Math.ceil(k / 2)) * BEAT; }
export function strikeTime(k, place) { return rowStart(k) + place * BEAT; }
export function touchLength(t) { return rowStart(t.rows.length) + 3; }

// the day's ringing (local time): 8:00 call changes, 12:00 plain hunt, 17:00 evening practice; Sundays 10:00 a touch
export function scheduleFor(date) {
  const s = [{ at: 8 * 60, kind: "morning", title: "Morning call changes" }, { at: 12 * 60, kind: "noon", title: "The noon hunt" }, { at: 17 * 60, kind: "evening", title: "Evening practice" }];
  if (date.getDay() === 0) s.splice(1, 0, { at: 10 * 60, kind: "sunday", title: "Sunday service ringing" });
  return s;
}
const cache = {};
export function touchCached(kind) { return cache[kind] ??= touchFor(kind); }

// what's happening in the tower at this moment
export function bellsAt(now = new Date()) {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const secs = (now - d0) / 1000;
  for (const s of scheduleFor(now)) {
    const t = touchCached(s.kind), start = s.at * 60, len = touchLength(t);
    if (secs >= start - 240 && secs < start) return { stage: "lookto", soon: s, mins: Math.ceil((start - secs) / 60), touch: t, start };
    if (secs >= start && secs < start + len) {
      const tt = secs - start;
      let k = 0; while (k < t.rows.length - 1 && rowStart(k + 1) <= tt) k++;
      const call = t.calls.filter(c => rowStart(c.at) - 1.6 <= tt).pop();
      return { stage: tt < PREROLL ? "lookto" : tt > rowStart(t.rows.length) ? "stand" : "ringing", soon: s, touch: t, start, t: tt, row: k, current: t.rows[k], call: call?.text, callAge: call ? tt - (rowStart(call.at) - 1.6) : 99 };
    }
  }
  const next = scheduleFor(now).find(s => s.at * 60 > secs);
  return { stage: "quiet", next };
}

// every blow between two times (seconds into a touch): [{ bell (1-6), place (0-5), row, time }]
export function strikesBetween(t, a, b) {
  const out = [];
  if (b <= a) return out;
  for (let k = 0; k < t.rows.length; k++) {
    const r0 = rowStart(k);
    if (r0 > b) break;
    if (r0 + N * BEAT < a) continue;
    for (let p = 0; p < N; p++) { const st = r0 + p * BEAT; if (st > a && st <= b) out.push({ bell: t.rows[k][p], place: p, row: k, time: st }); }
  }
  return out;
}

// how many changes rung today so far (for the peal board and the Courier)
export function changesToday(now = new Date()) {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0); const secs = (now - d0) / 1000;
  let n = 0;
  for (const s of scheduleFor(now)) {
    const t = touchCached(s.kind), start = s.at * 60;
    if (secs >= start + touchLength(t)) n += t.rows.length;
    else if (secs >= start) { const b = bellsAt(now); n += b.row ?? 0; }
  }
  return n;
}

// any ring of n bells: a major scale coming down to the tenor on middle C (6 bells = FREQ above)
export function freqFor(bell, n) {
  const steps = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];   // semitones up the major scale
  return 261.63 * Math.pow(2, steps[n - bell] / 12);
}

// a little Web Audio bell (pass an AudioContext). size 0..1 scales how long it rings; gain = loudness
export function strike(ac, bell, when = ac.currentTime, gain = 0.25, dest = ac.destination, f = FREQ[bell - 1] ?? freqFor(bell, 8)) {
  const size = 0.65 + Math.min(7, bell - 1) * 0.07;
  const out = ac.createGain(); out.gain.value = gain; out.connect(dest);
  for (const [ratio, amp, decay] of PARTIALS) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine"; o.frequency.value = f * ratio * (1 + (Math.random() - 0.5) * 0.002);
    const d = decay * size;
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(amp, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, when + d);
    o.connect(g); g.connect(out); o.start(when); o.stop(when + d + 0.05);
  }
  // the hammer's clack
  const len = Math.floor(ac.sampleRate * 0.03), buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const nz = ac.createBufferSource(), bp = ac.createBiquadFilter(), ng = ac.createGain();
  nz.buffer = buf; bp.type = "bandpass"; bp.frequency.value = f * 6; bp.Q.value = 2; ng.gain.value = 0.25;
  nz.connect(bp); bp.connect(ng); ng.connect(out); nz.start(when);
}
