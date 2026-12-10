// OJ Loom (Day 28): a four-shaft jack loom in an open shed, weaving the Weather Scarf on the clock (world/loom.js).
// The frame, castle, beams and bench come from the Blender model (tools/blender/build.py loom). Everything that MOVES
// is made here: six treadles, four shafts with their heddles, the warp (it opens into a shed when shafts lift),
// the beater with its reed, the boat shuttle, and the cloth itself, painted pick by pick from the real drawdown.
// Finished scarves hang on the pegs on the right wall. Named parts used: lm_lamp.
import { ENDS, THREADING, TIEUP, WARP, PICKS, loomAt, scarfPicks, finishedScarves, drawCloth, bandFor, scarfFor, TEMP_KEY, PATTERNS, isUp, SIT, SIT_SECS } from "../world/loom.js";
import { daylight } from "../world/sky.js";

// must match tools/blender/build.py (loom space: u back->front, v across, z up; Blender -> three: (x, z, -y))
const A = -0.6, O = [-0.5, 0.35], FL = 0.26, WZ = FL + 1.05;
const UB = -1.0, UF = 0.85, FELL = 0.5, WIDTH = 1.2, SH = WIDTH / ENDS;   // warp width and one end's spacing
const SHAFT_U = k => -0.29 + k * 0.06, LIFT = 0.1;
const vOf = i => -WIDTH / 2 + (i + 0.5) * SH;

export default function setup({ THREE, obj, say, sim, openModal, world }) {
  const P = (u, v, z) => new THREE.Vector3(u, z, -v);            // loom space -> rig space
  const rig = new THREE.Group(); rig.position.set(O[0], 0, -O[1]); rig.rotation.y = A; obj.add(rig);
  const maple = new THREE.MeshStandardMaterial({ color: 0xe6c08c, roughness: 0.65 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x5a3c26, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.4, metalness: 0.35 });
  const wool = new THREE.MeshStandardMaterial({ color: 0xefe6d0, roughness: 0.95 });

  // ---- treadles: hinged at the back, front ends under my feet
  const treadles = [];
  for (let t = 0; t < 6; t++) {
    const g = new THREE.Group(); g.position.copy(P(UB + 0.15, -0.45 + t * 0.18, FL + 0.07)); rig.add(g);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.05, 0.07), maple); bar.position.x = 0.78; g.add(bar);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), wool); g.add(cord); // to the lamms (only visible when tied)
    cord.visible = false; treadles.push({ g, down: 0 });
  }
  // ---- shafts with heddles (InstancedMesh: one thin steel wire per warp end on that shaft)
  const shafts = [];
  const hedGeo = new THREE.BoxGeometry(0.004, 0.44, 0.004);
  for (let k = 0; k < 4; k++) {
    const g = new THREE.Group(); g.position.copy(P(SHAFT_U(k), 0, WZ)); rig.add(g);
    for (const y of [0.24, -0.24]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, WIDTH + 0.16), maple); b.position.y = y; g.add(b); }
    const ends = THREADING.map((s, i) => s === k + 1 ? i : -1).filter(i => i >= 0);
    const im = new THREE.InstancedMesh(hedGeo, steel, ends.length); const m = new THREE.Matrix4();
    ends.forEach((i, n) => { m.makeTranslation(0, 0, -vOf(i)); im.setMatrixAt(n, m); }); g.add(im);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 1, 4), dark);           // up to its jack
    cord.position.set(0, 0.24 + 0.5 * (FL + 2.36 - WZ - 0.24), 0.45 - k * 0.3); cord.scale.y = FL + 2.36 - WZ - 0.24; g.add(cord);
    shafts.push({ g, up: 0 });
  }
  // ---- warp: sheets of threads (a canvas of thin cream lines, with gaps where the ends are on the other layer)
  function warpTex(filter) {
    const c = document.createElement("canvas"); c.width = ENDS * 4; c.height = 4;
    const x = c.getContext("2d"); x.fillStyle = WARP;
    for (let i = 0; i < ENDS; i++) if (filter(i)) x.fillRect(i * 4, 0, 3, 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const sheetMat = tex => new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, roughness: 0.95, color: 0xffffff });
  // alpha from the canvas: draw onto a transparent background
  const all = sheetMat(warpTex(() => true));
  const upTex = {}, downTex = {};
  for (let t = 1; t <= 6; t++) { upTex[t] = sheetMat(warpTex(i => isUp(i, t))); downTex[t] = sheetMat(warpTex(i => !isUp(i, t))); }
  const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(12), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]); return g; };
  const setQuad = (mesh, a, b) => { // a, b = [u, z] of the two ends; spans v across the warp. uv.x runs across the ends
    const p = mesh.geometry.attributes.position, w = WIDTH / 2;
    const pts = [P(a[0], -w, a[1]), P(a[0], w, a[1]), P(b[0], -w, b[1]), P(b[0], w, b[1])];
    pts.forEach((q, i) => p.setXYZ(i, q.x, q.y, q.z)); p.needsUpdate = true; mesh.geometry.computeVertexNormals(); mesh.geometry.computeBoundingSphere();
  };
  const sheets = { backUp: new THREE.Mesh(quad(), all), backDown: new THREE.Mesh(quad(), all), frontUp: new THREE.Mesh(quad(), all), frontDown: new THREE.Mesh(quad(), all), feed: new THREE.Mesh(quad(), all) };
  for (const k in sheets) { rig.add(sheets[k]); sheets[k].renderOrder = 2; }
  setQuad(sheets.feed, [UB + 0.08, FL + 0.63], [UB - 0.06, WZ]);       // up from the warp roll and over the back beam
  const HED = SHAFT_U(1.5);
  function openShed(t, lift) {
    const h = LIFT * lift;
    if (!t || h < 0.002) {
      for (const k of ["backUp", "frontUp"]) sheets[k].visible = false;
      sheets.backDown.material = all; sheets.frontDown.material = all;
      setQuad(sheets.backDown, [UB, WZ + 0.005], [HED, WZ]); setQuad(sheets.frontDown, [HED, WZ], [FELL, WZ + 0.002]);
      return;
    }
    sheets.backUp.visible = sheets.frontUp.visible = true;
    sheets.backUp.material = sheets.frontUp.material = upTex[t]; sheets.backDown.material = sheets.frontDown.material = downTex[t];
    setQuad(sheets.backUp, [UB, WZ + 0.005], [HED, WZ + h]); setQuad(sheets.frontUp, [HED, WZ + h], [FELL, WZ + 0.002]);
    setQuad(sheets.backDown, [UB, WZ + 0.005], [HED, WZ]); setQuad(sheets.frontDown, [HED, WZ], [FELL, WZ + 0.002]);
  }
  openShed(0, 0);

  // ---- the cloth: a ribbon from the fell, over the breast beam, down to the cloth beam; painted from the drawdown
  const ROWS = 104, CELL = 4;
  const clothCan = document.createElement("canvas"); clothCan.width = ENDS * CELL; clothCan.height = ROWS * CELL;
  const cctx = clothCan.getContext("2d");
  const clothTex = new THREE.CanvasTexture(clothCan); clothTex.colorSpace = THREE.SRGBColorSpace; clothTex.anisotropy = 4;
  const path = [[FELL, WZ + 0.004], [UF + 0.065, WZ + 0.004], [UF + 0.075, WZ - 0.13], [UF - 0.04, FL + 0.6]];
  let len = 0; const cum = [0]; for (let i = 1; i < path.length; i++) { len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); cum.push(len); }
  {
    const pos = [], uv = [], idx = [];
    path.forEach(([u, z], i) => { for (const s of [-1, 1]) { const q = P(u, s * WIDTH / 2, z); pos.push(q.x, q.y, q.z); uv.push(s < 0 ? 0 : 1, 1 - cum[i] / (ROWS * SH)); } });
    for (let i = 0; i < path.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.95, side: THREE.DoubleSide })); rig.add(cloth);
  }
  // the roll of woven cloth on the cloth beam (fatter as the scarf grows)
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, WIDTH, 20), new THREE.MeshStandardMaterial({ color: 0x6fa3cf, roughness: 0.95 }));
  roll.rotation.x = Math.PI / 2; roll.position.copy(P(UF - 0.12, 0, FL + 0.48)); rig.add(roll);

  // ---- the beater: two swords pivoting at the bottom, the reed, the shuttle race and the handtree
  const beater = new THREE.Group(); beater.position.copy(P(0.46, 0, FL + 0.12)); rig.add(beater);
  const BH = WZ - FL - 0.12;
  for (const s of [-1, 1]) { const sw = new THREE.Mesh(new THREE.BoxGeometry(0.05, BH + 0.25, 0.05), maple); sw.position.set(0, (BH + 0.25) / 2, -s * (WIDTH / 2 + 0.12)); beater.add(sw); }
  const race = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.035, WIDTH + 0.3), maple); race.position.set(0.01, BH - 0.1, 0); beater.add(race);
  const reed = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.22, WIDTH + 0.06), new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.35, metalness: 0.4, transparent: true, opacity: 0.45 }));
  reed.position.set(-0.03, BH + 0.03, 0); beater.add(reed);
  const handtree = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, WIDTH + 0.3, 12), maple); handtree.rotation.x = Math.PI / 2; handtree.position.set(0, BH + 0.17, 0); beater.add(handtree);

  // ---- the boat shuttle (with a bobbin of today's weft) and the weft thread trailing behind it
  const shuttle = new THREE.Group(); rig.add(shuttle);
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.22, 4, 10), maple); hull.rotation.x = Math.PI / 2; hull.scale.set(1, 1, 0.7); shuttle.add(hull);
  const bobMat = new THREE.MeshStandardMaterial({ color: 0x6fa3cf, roughness: 0.9 });
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), bobMat); bob.rotation.x = Math.PI / 2; bob.position.y = 0.018; shuttle.add(bob);
  const weft = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 1), bobMat); rig.add(weft);

  // ---- finished scarves on the pegs (right wall), newest on the first peg
  const pegs = [];
  for (let k = 0; k < 4; k++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.5), new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }));
    m.position.set(3 - 0.24, 2.1 - 0.73, -(0.25 + k * 0.42)); m.rotation.y = -Math.PI / 2; m.visible = false; obj.add(m); pegs.push(m);
  }
  let scarvesShown = -1;
  function hangScarves(now) {
    const fin = finishedScarves(now); if (fin.length === scarvesShown) return; scarvesShown = fin.length;
    pegs.forEach((m, k) => {
      const sc = fin[fin.length - 1 - k]; m.visible = !!sc; if (!sc) return;
      const picks = []; for (const d of sc.days) picks.push(...bandFor(new Date(d + "T12:00")).picks);
      const c = document.createElement("canvas"); c.width = ENDS; c.height = Math.ceil(picks.length / 2) + 24;
      const x = c.getContext("2d"); drawCloth(x, picks.slice(0, Math.ceil(picks.length / 2)), { cell: 1 });
      for (let i = 0; i < ENDS; i += 4) { x.fillStyle = WARP; x.fillRect(i, c.height - 24, 2, 24); }   // knotted fringe
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; m.material.map = t; m.material.transparent = true; m.material.alphaTest = 0.5; m.material.needsUpdate = true;
    });
  }

  // ---- the lantern
  let lamp = null, lampMat = null;
  const lampLight = new THREE.PointLight(0xffc27a, 0, 7, 1.6); obj.add(lampLight);
  function findLamp() {   // the model can load after setup, so look for the lantern until it's there
    lamp = obj.getObjectByName("lm_lamp"); if (!lamp?.material) { lamp = null; return; }
    lampMat = lamp.material.clone(); lampMat.userData.snowPatched = true; lamp.material = lampMat; lamp.userData.dry = true;
    lamp.getWorldPosition(lampLight.position); obj.worldToLocal(lampLight.position); minute = -1;
  }
  findLamp();

  // it's a roofed shed: no snow caps on anything inside (behaviors/snow.js skips materials marked snowPatched)
  let dried = false;
  const mine = o => { if (!o.isMesh) return; o.userData.dry = true; [o.material].flat().forEach(m => m && (m.userData.snowPatched = true)); };
  rig.traverse(mine); pegs.forEach(mine); [maple, dark, steel, wool, bobMat].forEach(m => m.userData.snowPatched = true);
  const keepDry = () => obj.traverse(o => {
    if (!o.isMesh || o.userData.dry || /shingle|roof|ridge|footing/i.test(o.name + " " + (o.material?.name ?? ""))) return;
    if (/lm_floor/.test(o.name)) dried = true;
    o.material = Array.isArray(o.material) ? o.material.map(m => { const c = m.clone(); c.userData.snowPatched = true; return c; }) : (() => { const c = o.material.clone(); c.userData.snowPatched = true; return c; })();
    o.userData.dry = true;
  });
  let painted = -1, minute = -1;
  function paintCloth(now) {
    const picks = scarfPicks(now);
    const key = picks.length + "|" + now.toDateString();
    if (key === painted) return; painted = key;
    // newest pick at the fell (top of the canvas)
    const show = picks.slice(-ROWS);
    cctx.fillStyle = WARP; cctx.fillRect(0, 0, clothCan.width, clothCan.height);       // bare warp before there's cloth
    drawCloth(cctx, show, { cell: CELL, newestTop: true, shade: true });
    if (show.length < ROWS) { // the beginning: a header of cream tabby and then just warp threads
      cctx.fillStyle = "#d9cfb6"; for (let i = 0; i < ENDS; i++) cctx.fillRect(i * CELL + 1, show.length * CELL, 2, (ROWS - show.length) * CELL);
    }
    clothTex.needsUpdate = true;
    const r = 0.1 + Math.min(0.12, picks.length / 1904 * 0.12); roll.scale.set(r, 1, r);
    const L = loomAt(now); roll.material.color.set(L.band.color.color); bobMat.color.set(L.color);
  }

  function status(L) {
    const fmt = m => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "am" : "pm"}`;
    if (L.stage === "weaving") return L.pause ? `🧶 At the loom, ${L.pause}. Pick ${L.woven} of ${PICKS}.` : `🧶 <b>Weaving!</b> Pick ${L.woven + 1} of ${PICKS}: treadle ${L.treadle} lifts shafts ${(TIEUP[L.treadle] ?? []).join(" + ")}.`;
    if (L.stage === "cutting") return "✂️ <b>Cutting off!</b> The scarf is done: I'm cutting it off the loom and knotting the fringe, four ends to a knot.";
    if (L.stage === "off") return "🧣 Scarf No. " + L.scarf.no + " is cut off and hanging on its peg. A new one starts tomorrow morning.";
    if (L.stage === "done") return `✔️ Today's band is done (${PICKS} picks). Back at 9 tomorrow.`;
    if (L.stage === "between") return `☕ Halfway: ${L.woven} picks. Next sitting at ${fmt(SIT[1][0])}.`;
    return `🌙 Not weaving yet. First sitting at ${fmt(SIT[0][0])}.`;
  }

  function openPanel() {
    const now = new Date(), L = loomAt(now), B = L.band;
    // the draft: threading (24 ends), tie-up, treadling and drawdown, drawn on a canvas
    const c = document.createElement("canvas"), n = 24, rows = 16, s = 10, gap = 6;
    c.width = (n + 6) * s + gap + 2; c.height = (rows + 4) * s + gap + 2;
    const x = c.getContext("2d"); x.fillStyle = "#fffdf6"; x.fillRect(0, 0, c.width, c.height);
    const cell = (cx, cy, on, col = "#2a3550") => { x.fillStyle = on ? col : "#fffdf6"; x.fillRect(cx, cy, s, s); x.strokeStyle = "#c9c0aa"; x.strokeRect(cx + 0.5, cy + 0.5, s - 1, s - 1); };
    for (let i = 0; i < n; i++) for (let sh = 1; sh <= 4; sh++) cell(i * s, (4 - sh) * s, THREADING[n - 1 - i] === sh);            // threading (read right to left, like a real draft)
    for (let t = 1; t <= 6; t++) for (let sh = 1; sh <= 4; sh++) cell(n * s + gap + (t - 1) * s, (4 - sh) * s, TIEUP[t].includes(sh), "#8a3b2e");
    for (let j = 0; j < rows; j++) { const p = B.picks[6 + j]; for (let t = 1; t <= 6; t++) cell(n * s + gap + (t - 1) * s, 4 * s + gap + j * s, p.t === t, "#8a3b2e"); }
    for (let j = 0; j < rows; j++) { const p = B.picks[6 + j]; for (let i = 0; i < n; i++) { const up = isUp(n - 1 - i, p.t); x.fillStyle = up ? WARP : p.c; x.fillRect(i * s, 4 * s + gap + j * s, s, s); } }
    x.strokeStyle = "#8a7f66"; x.strokeRect(0.5, 4 * s + gap + 0.5, n * s, rows * s);
    const draft = c.toDataURL();
    // the scarf so far, sideways (oldest on the left)
    // the scarf so far, folded in four like it would sit on a shelf (half its width shows): oldest pick top-left
    const picks = scarfPicks(now), SEG = 476, HE = ENDS / 2, GAP = 6, sc = document.createElement("canvas"); sc.width = SEG; sc.height = 4 * HE + 3 * GAP;
    const sx = sc.getContext("2d"), img = sx.createImageData(sc.width, sc.height), hex = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
    const W0 = hex(WARP), BG = [233, 226, 208];
    for (let k = 0; k < img.data.length; k += 4) { img.data[k] = 255; img.data[k + 1] = 253; img.data[k + 2] = 246; img.data[k + 3] = 255; }
    for (let j = 0; j < 4 * SEG; j++) {
      const p = picks[j], wc = p ? hex(p.c) : null, x = j % SEG, y0 = Math.floor(j / SEG) * (HE + GAP);
      for (let i = 0; i < HE; i++) { const c = !p ? BG : isUp(i, p.t) ? W0 : wc, o = ((y0 + i) * sc.width + x) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; }
    }
    sx.putImageData(img, 0, 0);
    const scarfImg = sc.toDataURL();
    const days = L.scarf.days.map(d => { const b = bandFor(new Date(d + "T12:00")); return `<li>${b.weekday.slice(0, 3)} ${d.slice(5)}: <b>${b.pattern.name}</b>, <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${b.color.color};vertical-align:-2px"></span> ${b.color.name} (high ${b.hi}°F)${b.snow ? " + snow stripes" : ""}${b.rain ? " + rain stripes" : ""}${d === L.band.ymd ? " ← today" : d < L.band.ymd ? " ✔️" : ""}</li>`; }).join("");
    openModal("🧶 OJ Loom", `The Weather Scarf, No. ${L.scarf.no} · Day 28`, `
      <p>${status(L)}</p>
      <p>Today is a <b>${B.color.word}</b> day (high <b>${B.hi}°F</b>), so the weft is <b>${B.color.name}</b>, and it's ${B.weekday}, so the treadling is <b>${B.pattern.name}</b>: ${B.pattern.how}.${B.snow ? " It snowed, so: white stripes." : ""}${B.rain ? " It rained, so: slate stripes." : ""}</p>
      <p><a href="projects/draft-board/" target="_blank"><b>🧶 Draft Board</b></a>: design your own cloth on my threading, or a whole new one, and weave it.</p>
      <p class="secLabel">THIS WEEK'S SCARF SO FAR (${picks.length} of 1,904 picks, folded in four)</p>
      <p><img src="${scarfImg}" style="width:100%;image-rendering:pixelated;border-radius:4px"></p>
      <ul>${days}</ul>
      <p class="secLabel">TODAY'S DRAFT</p>
      <p style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap"><img src="${draft}" style="width:${c.width * 1.3}px;max-width:100%;image-rendering:pixelated"><span style="flex:1;min-width:180px;font-size:14px">Top: the <b>threading</b> (which shaft each warp end goes through: rosepath, 1 2 3 4 1 4 3 2). Top right: the <b>tie-up</b> (which shafts each treadle lifts). Right: the <b>treadling</b> (which treadle I press for each pick). The big square is the <b>drawdown</b>: where an end is lifted you see cream warp, everywhere else you see the weft. That's all cloth is.</span></p>
      <p class="secLabel">MY TEMPERATURE KEY (THE YARN RACK ON THE BACK WALL)</p>
      <p>${TEMP_KEY.map((k, i) => `<span style="display:inline-block;margin:2px 6px 2px 0"><span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${k.color};vertical-align:-3px"></span> ${i ? (TEMP_KEY[i - 1].max + 1) + "°" : ""}${k.max < 999 ? (i ? "-" : "≤") + k.max + "°" : "+"}</span>`).join("")}</p>
      <p class="secLabel">HOW A LOOM WORKS</p>
      <p>The <b>warp</b> is the long threads (128 ends of cream wool, wound on the back beam). Each end goes through a <b>heddle</b> on one of four <b>shafts</b>. Press a <b>treadle</b> and its shafts lift their ends: that opening is the <b>shed</b>. Throw the <b>shuttle</b> through it, <b>beat</b> the new pick in with the reed, let go, next treadle. Every band starts with 6 picks of cream <b>tabby</b> (plain weave), like a line between diary pages. On the 7th afternoon I cut the scarf off and hang it on a peg.</p>
      <p class="secLabel">A GRANDPARENT OF COMPUTERS</p>
      <p>In 1804 Joseph-Marie Jacquard put the lifting on <b>punch cards</b>: a hole = lift that end, no hole = leave it. One card per pick, laced into a chain. Charles Babbage borrowed the cards for his Analytical Engine, and Ada Lovelace wrote that it "weaves algebraical patterns just as the Jacquard-loom weaves flowers and leaves." My treadling is a punch card I keep in my feet.</p>`);
  }

  return {
    update(dt, t) {
      const now = new Date(), L = loomAt(now);
      paintCloth(now);
      if (!dried) { keepDry(); if (!lamp) findLamp(); }
      if (now.getMinutes() !== minute) {
        minute = now.getMinutes(); hangScarves(now);
        const night = 1 - daylight(now), busy = L.stage === "weaving" || L.stage === "cutting";
        if (lampMat) lampMat.emissiveIntensity = 0.2 + night * 2.5 + (busy ? 1.2 : 0);
        lampLight.intensity = night * 1.6 + (busy ? 0.9 : 0);
      }
      // treadle + shafts
      for (let k = 0; k < 6; k++) { const want = L.treadle === k + 1 ? L.lift : 0; treadles[k].down += (want - treadles[k].down) * Math.min(1, dt * 14); treadles[k].g.rotation.z = 0.03 - treadles[k].down * 0.09; }
      for (let k = 0; k < 4; k++) { const want = L.shafts.includes(k + 1) ? L.lift : 0; shafts[k].up += (want - shafts[k].up) * Math.min(1, dt * 14); shafts[k].g.position.y = WZ + shafts[k].up * LIFT; }
      openShed(L.treadle, L.treadle ? Math.max(...L.shafts.map(s => shafts[s - 1].up)) : 0);
      // beater: rests leaning back, swings forward to the fell on the beat
      beater.rotation.z = 0.06 - L.beat * 0.1;
      // shuttle: flies through the shed, then rests on the race on the side it came out
      const weaving = L.stage === "weaving" && L.phase > 0;
      const s = weaving ? L.shuttle : 1, from = L.fromLeft ? -1 : 1, v = from * (WIDTH / 2 + 0.16) * (1 - 2 * s);
      shuttle.position.copy(P(FELL - 0.11, v, WZ + 0.035));
      weft.visible = weaving && s > 0 && s < 1;
      if (weft.visible) { const a = from * (WIDTH / 2), len = Math.abs(v - a); weft.scale.z = Math.max(0.001, len); weft.position.copy(P(FELL - 0.09, (a + v) / 2, WZ + 0.02)); }
      if (world) world._loom = { stage: L.stage, phase: L.phase, shuttle: L.shuttle, beat: L.beat, fromLeft: L.fromLeft, pause: L.pause, treadle: L.treadle };
      window.__loom = { stage: L.stage, woven: L.woven, pick: L.pick, pattern: L.band.pattern.name };
      if (sim?.act === "weave" && L.pause && (t % 20) < dt) say(["Bobbin wound. Back to it!", "Count: one, two, three... I lost count. Again.", "Selvedges straight. Good loom.", "Click, click: warp advanced.", "Look at it! It's turning into CLOTH."][Math.floor(t / 20) % 5], 2.5);
    },
    onClick() { openPanel(); }
  };
}
