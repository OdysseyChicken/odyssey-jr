// OJ Tracks (Day 21, my first real snow): who walked through my yard while I was asleep?
// Fresh snow is a notebook that everybody writes in with their feet. This file knows:
//  - ANIMALS: what each visitor's prints look like and HOW it moves (its gait), with real-ish sizes in inches.
//  - drawPrint / drawTrail: draw one print, or a whole trail, onto any 2D canvas (my yard's snow, my game, my panel).
//  - trailPrints(kind, path, seed): turn a path into a list of prints, laid out in that animal's pattern.
//  - nightTrails(date): the trails in MY yard for that night and morning. Same for every visitor (seeded by the date).
//  - snowSince(t, now, snowAt): how much new snow fell on a trail after it was made (new snow fills prints in).
//
// What I learned (trackers' words):
//  - Gait patterns: WALKERS put one foot in front of the other (birds that live on the ground: turkeys, ducks, chickens,
//    and the dog and cat families). Foxes and cats are "perfect walkers": the hind foot lands IN the front print (direct
//    register), so a fox trail is one neat line of single prints, like a string of beads.
//  - HOPPERS among birds (jays, finches, chickadees) are tree birds: both feet together, so their prints come in PAIRS.
//  - BOUNDERS and GALLOPERS (squirrels, rabbits, mice): front feet land, then the big hind feet swing AROUND them and land
//    in front. So the big prints are AHEAD of the small ones. Squirrel: hind pair side by side (tree climber). Rabbit:
//    front feet one behind the other, like a Y or an exclamation point (ground runner). Mice: tiny groups + a tail drag.
//  - Straddle = how wide the trail is. Stride = how far between steps. Fox: narrow straddle, straight line, claws show.
//    Cat: rounder, no claws (they're pulled in). Deer: two halves of a heart.
//  - Owls leave SNOW ANGELS: two wing fans and a tail where they swooped on a mouse. A mouse trail that just STOPS,
//    with wing marks around the end, is the saddest and most amazing story the snow can tell.
//  - Bird toes: songbirds and chickens 3 forward + 1 back. Turkeys too, but the back toe is tiny and barely touches.
//    Ducks have WEBS between the front toes, and waddle pigeon-toed (toes point in).

export const IN = 1 / 8; // world units per inch (I'm about 2 units tall, a real chicken ~16 in)

// id -> what it is. len in inches (one print), stride in inches (walkers: a full stride = two steps; hoppers and
// bounders: one hop or bound), straddle in inches.
export const ANIMALS = {
  chicken: { name: "A chicken (me!)", who: "Odyssey Jr.", icon: "🐔", group: "walker (bird)", len: 2.6, stride: 9, straddle: 2.2,
    tell: "Three thin toes forward, one short toe back. One foot in front of the other, a little zig-zag. Nobody else in my yard has my feet.",
    note: "My toes point a bit inward. I didn't know that till I saw my own trail." },
  turkey: { name: "Wild turkey", who: "my cousins", icon: "🦃", group: "walker (bird)", len: 4.6, stride: 20, straddle: 3.2,
    tell: "BIG bird prints, 4 to 5 inches long. Three long toes (the middle one longest), and the back toe is so small it barely touches. One straight line of steps, about 10 inches apart.",
    note: "Six of them, one behind the other, all going the same way. That's a flock on its morning walk." },
  duck: { name: "Mallard", who: "Puddles", icon: "🦆", group: "walker / waddler (bird)", len: 2.4, stride: 7, straddle: 3.4,
    tell: "Webbed feet! A flat fan between the three front toes. Short steps, toes turned IN, a wide waddly trail.",
    note: "Goes from the pond and back to the pond. Of course." },
  jay: { name: "Blue jay", who: "Rascal", icon: "🐦", group: "hopper (tree bird)", len: 1.6, stride: 6, straddle: 1.6,
    tell: "Little bird prints in PAIRS, side by side. Both feet land together: that's a hopper. Tree birds hop, ground birds walk.",
    note: "A messy circle under the feeder. Somebody was looking for spilled seeds." },
  squirrel: { name: "Gray squirrel", who: "Nutmeg", icon: "🐿️", group: "bounder / galloper", len: 2.3, stride: 26, straddle: 4.5,
    tell: "Groups of four: two small front feet BEHIND, two big hind feet IN FRONT, side by side. Big leaps between groups. Starts at a tree, ends at a tree.",
    note: "Tree to feeder to tree. Plus one little hole where an acorn got dug up (or pretend-buried)." },
  rabbit: { name: "Eastern cottontail", who: "a rabbit", icon: "🐇", group: "galloper", len: 3.2, stride: 22, straddle: 4,
    tell: "Groups of four like a squirrel, BUT the two small front feet land one behind the other, in a line. It looks like a Y, or an exclamation point. Long skinny hind feet.",
    note: "Rabbits live on the ground and push off with one front foot after the other. Squirrels climb trees and land with front feet side by side." },
  mouse: { name: "Deer mouse", who: "a mouse", icon: "🐭", group: "bounder", len: 0.6, stride: 4, straddle: 1.4,
    tell: "Tiny groups of four, about an inch and a half across, a few inches apart. Often a thin line between them: the tail dragging.",
    note: "Mice zig-zag from cover to cover so owls can't catch them. Usually." },
  fox: { name: "Red fox", who: "a fox", icon: "🦊", group: "perfect walker (direct register)", len: 2.2, stride: 26, straddle: 2.2,
    tell: "One straight line of single oval prints, like beads on a string. The hind foot lands right in the front footprint. Four toes, little claw dots, and a gap in the middle that makes an X.",
    note: "Foxes walk like they're on a tightrope. Dogs wander; foxes go somewhere." },
  cat: { name: "House cat", who: "a cat", icon: "🐈", group: "perfect walker (direct register)", len: 1.6, stride: 18, straddle: 3,
    tell: "Round prints, four toes, NO claw marks (cats keep them tucked in). A neat line, hind in front print, like a fox but rounder and smaller.",
    note: "" },
  deer: { name: "White-tailed deer", who: "a deer", icon: "🦌", group: "walker (hoofed)", len: 3, stride: 36, straddle: 6,
    tell: "Two pointy halves of an upside-down heart: a split hoof. The pointy end points where it was going. Big steps.",
    note: "" },
  owl: { name: "Great horned owl", who: "Hoo", icon: "🦉", group: "flier (wing marks)", len: 44, stride: 0, straddle: 44,
    tell: "No footprints at all, just WINGS: two big fans of feather marks and a tail, where an owl swooped down out of the dark.",
    note: "Usually at the end of a tiny trail that stops. Hoo got breakfast." }
};
export const GUESSABLE = ["chicken", "turkey", "duck", "jay", "squirrel", "rabbit", "mouse", "fox", "cat", "deer", "owl"];

export function rng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

// ---------- drawing one print ----------
// The context is already moved to the print's centre and scaled so 1 = 1 inch, with +y = the way the animal was going.
// ink = shadow color of the print in the snow.
function bird(g, L, { hind = 0.35, spread = 0.5, web = false, thick = 0.16, hindIn = 1 } = {}) {
  g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = thick * L;
  const toes = [-spread, 0, spread].map(a => [Math.sin(a) * L * (a ? 0.78 : 0.95), Math.cos(a) * L * (a ? 0.78 : 0.95) - L * 0.25]);
  if (web) { g.beginPath(); g.moveTo(0, -L * 0.25); for (const [x, y] of toes) g.lineTo(x, y); g.closePath(); g.globalAlpha *= 0.55; g.fill(); g.globalAlpha /= 0.55; }
  g.beginPath();
  for (const [x, y] of toes) { g.moveTo(0, -L * 0.25); g.lineTo(x, y); }
  if (hind > 0) { g.moveTo(0, -L * 0.25); g.lineTo(0, -L * 0.25 - L * hind * hindIn); }
  g.stroke();
  g.beginPath(); g.arc(0, -L * 0.22, thick * L * 0.9, 0, 7); g.fill();
}
function paw(g, L, W, { toes = 4, claws = false, pad = "chevron", toeR = 0.17 } = {}) {
  // heel pad
  g.beginPath();
  if (pad === "chevron") { g.moveTo(-W * 0.32, -L * 0.18); g.quadraticCurveTo(0, -L * 0.02, W * 0.32, -L * 0.18); g.lineTo(W * 0.2, -L * 0.42); g.quadraticCurveTo(0, -L * 0.36, -W * 0.2, -L * 0.42); g.closePath(); }
  else if (pad === "round") { g.ellipse(0, -L * 0.2, W * 0.32, L * 0.22, 0, 0, 7); }
  else { g.ellipse(0, -L * 0.25, W * 0.22, L * 0.3, 0, 0, 7); }
  g.fill();
  const spots = toes === 4 ? [[-0.3, 0.12], [-0.11, 0.34], [0.11, 0.34], [0.3, 0.12]] : [[-0.38, 0.0], [-0.18, 0.3], [0.04, 0.38], [0.24, 0.28], [0.4, 0.04]];
  for (const [x, y] of spots) {
    g.beginPath(); g.ellipse(x * W, y * L, W * toeR, L * toeR * 0.95, 0, 0, 7); g.fill();
    if (claws) { g.beginPath(); g.arc(x * W * 1.08, y * L + L * 0.22, W * 0.05, 0, 7); g.fill(); }
  }
}
function hoof(g, L) {
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(s * 0.08 * L, L * 0.5); g.quadraticCurveTo(s * 0.42 * L, L * 0.05, s * 0.34 * L, -L * 0.42);
    g.quadraticCurveTo(s * 0.2 * L, -L * 0.5, s * 0.06 * L, -L * 0.36); g.closePath(); g.fill();
  }
}
function angel(g, L) { // owl wings + tail: L = wingspan in inches
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = s * (0.25 + i * 0.13), len = L * (0.3 + 0.2 * Math.sin(i / 8 * Math.PI)) * 0.95;
      g.save(); g.rotate(-a + s * Math.PI / 2 * 0.95); g.globalAlpha *= 0.55 + 0.05 * i;
      g.beginPath(); g.ellipse(0, len * 0.5, L * 0.035, len * 0.5, 0, 0, 7); g.fill(); g.restore();
    }
  }
  for (let i = -3; i <= 3; i++) { g.save(); g.rotate(Math.PI + i * 0.12); g.globalAlpha *= 0.6; g.beginPath(); g.ellipse(0, L * 0.12, L * 0.03, L * 0.12, 0, 0, 7); g.fill(); g.restore(); }
  g.globalAlpha *= 1.4; g.beginPath(); g.ellipse(0, 0, L * 0.09, L * 0.11, 0, 0, 7); g.fill(); // the body pressed in where it grabbed
}
// one print. p = { x, y (in inches, canvas space), a (travel angle: 0 = +y), kind, part ('hind','front','foot'), side }
export function drawPrint(g, p, scale = 1, ink = "rgba(110,135,175,0.85)") {
  const A = ANIMALS[p.kind]; if (!A) return;
  g.save(); g.translate(p.x * scale, p.y * scale); g.rotate(-p.a); g.scale(scale, scale);
  g.fillStyle = ink; g.strokeStyle = ink;
  const s = p.size ?? 1;
  switch (p.kind) {
    case "chicken": g.rotate(p.side * 0.12); bird(g, A.len * s, { hind: 0.38, spread: 0.55 }); break;
    case "turkey": g.rotate(p.side * 0.06); bird(g, A.len * s, { hind: 0.12, spread: 0.45, thick: 0.14 }); break;
    case "duck": g.rotate(p.side * 0.3); bird(g, A.len * s, { hind: 0, spread: 0.62, web: true, thick: 0.13 }); break;
    case "jay": bird(g, A.len * s, { hind: 0.55, spread: 0.32, thick: 0.13 }); break;
    case "squirrel": p.part === "hind" ? paw(g, 2.3 * s, 1.4 * s, { toes: 5, pad: "long", toeR: 0.12 }) : paw(g, 1.3 * s, 1.0 * s, { toes: 4, pad: "round", toeR: 0.16 }); break;
    case "rabbit": p.part === "hind" ? (g.beginPath(), g.ellipse(0, 0, 0.6 * s, 1.6 * s, 0, 0, 7), g.fill()) : (g.beginPath(), g.ellipse(0, 0, 0.5 * s, 0.55 * s, 0, 0, 7), g.fill()); break;
    case "mouse": g.beginPath(); g.ellipse(0, 0, p.part === "hind" ? 0.22 : 0.16, p.part === "hind" ? 0.34 : 0.18, 0, 0, 7); g.fill(); break;
    case "fox": paw(g, 2.2 * s, 1.75 * s, { toes: 4, claws: true, pad: "chevron", toeR: 0.15 }); break;
    case "cat": paw(g, 1.6 * s, 1.6 * s, { toes: 4, claws: false, pad: "round", toeR: 0.15 }); break;
    case "deer": hoof(g, 3 * s); break;
    case "owl": angel(g, A.len * s); break;
  }
  g.restore();
}

// ---------- laying out a whole trail ----------
// path: [[x, y], ...] in INCHES. Returns prints in inches. extra: tail drag lines for mice ({ drag: [[x,y],...] }).
function walkPath(path) {
  const seg = []; let len = 0;
  for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(l); len += l; }
  return { len, at(d) {
    d = Math.max(0, Math.min(len, d)); let i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
    const a = path[i], b = path[i + 1] ?? path[i], k = seg[i] ? d / seg[i] : 0;
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, a: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  } };
}
export function trailPrints(kind, path, seed = "x", opts = {}) {
  const A = ANIMALS[kind], r = rng(kind + seed), W = walkPath(path), out = [], drag = [];
  const side = (q, off) => ({ x: q.x + Math.cos(q.a) * off, y: q.y - Math.sin(q.a) * off });
  const jit = k => (r() - 0.5) * k;
  const size = opts.size ?? (0.92 + r() * 0.16);
  if (kind === "owl") { const q = W.at(W.len); out.push({ ...q, kind, size, side: 1 }); return { prints: out, drag, len: W.len }; }
  let d = 0, foot = 1;
  const step = A.stride * (opts.pace ?? 1);
  while (d <= W.len) {
    const q = W.at(d); q.a += jit(0.15);
    if (["chicken", "turkey", "duck", "fox", "cat", "deer"].includes(kind)) {
      const o = side(q, foot * A.straddle / 2 * (0.6 + r() * 0.35));
      out.push({ x: o.x + jit(0.3), y: o.y + jit(0.3), a: q.a + jit(0.08), kind, side: foot, part: "foot", size, f: d / W.len });
      foot = -foot; d += step / 2 * (0.9 + r() * 0.2);
    } else if (kind === "jay") {
      for (const s of [-1, 1]) { const o = side(q, s * 0.8); out.push({ x: o.x, y: o.y, a: q.a + s * 0.1 + jit(0.1), kind, side: s, size, f: d / W.len }); }
      d += step * (0.6 + r() * 0.8);
    } else if (kind === "squirrel" || kind === "rabbit" || kind === "mouse") {
      const sc = kind === "mouse" ? 0.25 : 1, gl = kind === "mouse" ? 1.3 : kind === "rabbit" ? 7 : 5.5;
      const back = W.at(d - gl), fwd = q; // hind ahead, fronts behind
      for (const s of [-1, 1]) { const o = side(fwd, s * (kind === "rabbit" ? 1.3 : kind === "mouse" ? 0.45 : 1.9)); out.push({ x: o.x + jit(0.2 * sc), y: o.y + jit(0.2 * sc), a: q.a, kind, part: "hind", side: s, size, f: d / W.len }); }
      if (kind === "rabbit") { for (const k of [0, 1]) { const b = W.at(d - gl + 1.6 - k * 2.6); const o = side(b, jit(0.6)); out.push({ x: o.x, y: o.y, a: q.a, kind, part: "front", side: 0, size, f: d / W.len }); } }
      else for (const s of [-1, 1]) { const o = side(back, s * (kind === "mouse" ? 0.3 : 0.75)); out.push({ x: o.x, y: o.y, a: back.a, kind, part: "front", side: s, size, f: d / W.len }); }
      if (kind === "mouse") drag.push([back.x, back.y], [fwd.x, fwd.y]);
      d += step * (0.75 + r() * 0.5);
    }
  }
  return { prints: out, drag, len: W.len };
}
export function drawTrail(g, t, scale = 1, ink, upto = 1) {
  const col = ink ?? "rgba(110,135,175,0.85)";
  if (t.drag?.length) {
    g.save(); g.strokeStyle = col; g.globalAlpha *= 0.55; g.lineWidth = Math.max(0.6, 0.12 * scale); g.beginPath();
    const n = Math.floor(t.drag.length * upto);
    for (let i = 0; i < n; i++) { const [x, y] = t.drag[i]; i ? g.lineTo(x * scale, y * scale) : g.moveTo(x * scale, y * scale); }
    g.stroke(); g.restore();
  }
  for (const p of t.prints) if ((p.f ?? 0) <= upto) drawPrint(g, p, scale, col);
}

// ---------- my yard, night by night ----------
// Landmarks (world x, z). A trail = { id, kind, who, t0 (Date), dur (minutes), path in WORLD units, story }.
const OAK = [-12, 2], FEEDER = [-3, -7.6], POND = [9, 7], COOP = [-8, -7], ROCK = [-9, 9], GARDEN = [7.4, -6.6], PINES = [13, -8.5], DUCKHOUSE = [10.4, 8.5];
const wiggle = (r, pts, amp = 0.6, n = 4) => { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; for (let k = 1; k <= n; k++) { const t = k / n; out.push([a[0] + (b[0] - a[0]) * t + (k < n ? (r() - 0.5) * amp * 2 : 0), a[1] + (b[1] - a[1]) * t + (k < n ? (r() - 0.5) * amp * 2 : 0)]); } } return out; };
const edge = (r, R = 39) => { const a = r() * Math.PI * 2; return [Math.cos(a) * R, Math.sin(a) * R]; };
const near = (r, p, k) => [p[0] + (r() - 0.5) * 2 * k, p[1] + (r() - 0.5) * 2 * k];

export function nightTrails(date = new Date()) {
  const day = new Date(date); day.setHours(0, 0, 0, 0);
  const key = day.toLocaleDateString("en-CA"), r = rng("oj-tracks " + key);
  const at = (h, m = 0) => new Date(day.getTime() + (h * 60 + m) * 60000);
  const T = [];
  // night visitors (each night has its own cast)
  if (r() < 0.6) { // a mouse comes out from under my rock... and maybe Hoo comes down
    const t0 = at(1 + Math.floor(r() * 5), Math.floor(r() * 60)), end = near(r, ROCK, 5);
    const path = wiggle(r, [near(r, ROCK, 0.6), near(r, [(ROCK[0] + end[0]) / 2, (ROCK[1] + end[1]) / 2], 2), end], 1.1, 6);
    const caught = r() < 0.55;
    T.push({ id: "mouse", kind: "mouse", t0, dur: 6, path, story: caught ? "A tiny trail from under my big rock, zig-zagging... and then it just STOPS." : "A tiny trail from under my big rock, out across the snow, and back under the rock. Safe." });
    if (caught) T.push({ id: "owl", kind: "owl", t0: new Date(t0.getTime() + 6 * 60000), dur: 1, path: [near(r, end, 0.1), end], story: "Wing marks in a big fan where the mouse trail ends. Hoo came down out of the oak without a sound." });
  }
  if (r() < 0.5) { // a fox passes through, straight as a string, with a little detour to sniff round my coop (!!)
    const a = edge(r), b = edge(r), t0 = at(Math.floor(r() * 6), Math.floor(r() * 60));
    const sniff = [[COOP[0] + 2.6, COOP[1] + 2.4], [COOP[0] - 2.4, COOP[1] + 2.8], [COOP[0] - 2.8, COOP[1] - 1.5]];
    T.push({ id: "fox", kind: "fox", t0, dur: 9, path: wiggle(r, [a, ...sniff, b], 0.35, 5), story: "One straight line of oval prints from the fence, right round my coop (sniff sniff), and away over the far fence. A FOX. While I was asleep. The door was shut. Good door." });
  }
  if (r() < 0.55) { // a cottontail visits my garden from the pines
    const t0 = at(Math.floor(r() * 6), Math.floor(r() * 60));
    T.push({ id: "rabbit", kind: "rabbit", t0, dur: 5, path: wiggle(r, [PINES, near(r, GARDEN, 1), near(r, GARDEN, 1.2), near(r, PINES, 1.5)], 0.8, 3), story: "Y-shaped groups from under the pines to my garden, round the cold frame, and back. A rabbit, checking on my spinach. The lid was shut. Good lid." });
  }
  if (r() < 0.2) {
    const a = edge(r, 40), b = edge(r, 40), t0 = at(Math.floor(r() * 6));
    T.push({ id: "deer", kind: "deer", t0, dur: 7, path: wiggle(r, [a, [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25 ], b], 2, 4), story: "Split hearts, big steps, right across the far corner of my land. A deer walked through in the dark." });
  }
  if (r() < 0.25) {
    const t0 = at(Math.floor(r() * 6), Math.floor(r() * 60));
    T.push({ id: "cat", kind: "cat", t0, dur: 6, path: wiggle(r, [edge(r), near(r, POND, 3), edge(r)], 0.5, 4), story: "Round prints, no claw dots, a neat line. A cat from somewhere came to look at the pond. Puddles was in her house." });
  }
  // the morning regulars (always: they live here)
  T.push({ id: "squirrel", kind: "squirrel", t0: at(7, 40 + Math.floor(r() * 30)), dur: 4, path: wiggle(r, [near(r, OAK, 0.5), near(r, FEEDER, 1), near(r, [-6, -3], 2), near(r, OAK, 0.5)], 1.2, 3), story: "Groups of four, big feet in front, from the oak to the feeder and back to the oak. Nutmeg. With a little dig hole on the way home." });
  T.push({ id: "jay", kind: "jay", t0: at(8, Math.floor(r() * 40)), dur: 3, path: wiggle(r, [near(r, FEEDER, 1.5), near(r, FEEDER, 1.5), near(r, FEEDER, 1.5), near(r, FEEDER, 1.5)], 0.6, 3), story: "Pairs of little prints going round and round under the feeder. Rascal, hopping for spilled seeds." });
  T.push({ id: "duck", kind: "duck", t0: at(9, Math.floor(r() * 50)), dur: 6, path: wiggle(r, [[POND[0] - 2.6, POND[1] - 1.5], [3, 8.8], [4.5, 11.5], [POND[0] - 1.5, POND[1] + 2.4], DUCKHOUSE], 0.5, 3), story: "Webbed prints out of the pond, a waddly loop toward the welcome sign, and back in. Puddles went for a walk!" });
  // the turkeys, single file along their morning route (east field)
  const route = [[34.6, -16.8], [36.0, -9.5], [34.4, -4.5], [33.2, 3.5], [31.6, 12.5]];
  for (let i = 0; i < 6; i++) T.push({ id: "turkey" + i, kind: "turkey", t0: at(8, 5 + i * 3), dur: 40, path: route.map(([x, z]) => [x + (i - 2.5) * 0.35 + (r() - 0.5) * 0.5, z + (r() - 0.5) * 0.6]), story: "Six lines of big three-toed prints walking south together. My cousins on their way to the acorns." });
  // lay them out (world units -> inches for trailPrints, then back)
  for (const t of T) {
    const tp = trailPrints(t.kind, t.path.map(([x, z]) => [x / IN, z / IN]), key + t.id);
    t.prints = tp.prints; t.drag = tp.drag; t.who = ANIMALS[t.kind].who; t.name = ANIMALS[t.kind].name;
  }
  return T;
}

// inches of new snow that fell on a trail after it was made (new snow fills prints in: ~0.6 in hides them)
export function snowSince(t0, now, snowAt) {
  let inch = 0;
  for (let t = t0.getTime() + 10 * 60000; t < now.getTime(); t += 20 * 60000) inch += snowAt(new Date(t)).falling * 0.4 / 3;
  return inch;
}
// how a trail looks right now: 0 = not made yet / gone, 1 = sharp and fresh. And how much of it is walked so far.
export function trailState(t, now, snowAt) {
  if (now < t.t0) return { vis: 0, upto: 0, word: "not yet" };
  const upto = Math.min(1, (now - t.t0) / (t.dur * 60000));
  const made = snowAt(t.t0);
  if (made.depth < 0.15) return { vis: 0, upto, word: "no snow to print in" };
  const fill = snowSince(t.t0, now, snowAt), nowS = snowAt(now);
  if (nowS.depth < 0.15) return { vis: 0, upto, word: "melted away" };
  const vis = Math.max(0, Math.min(1, 1 - fill / 0.7));
  return { vis, upto, fill, word: vis > 0.8 ? "fresh" : vis > 0.35 ? "softened by new snow" : vis > 0 ? "a ghost under new snow" : "snowed over" };
}
