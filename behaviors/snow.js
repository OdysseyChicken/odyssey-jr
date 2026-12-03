// OJ Snow (Day 19): my Snow Study table, and the snow itself.
// - Snowflakes fall when my yard's weather comes down below freezing (world/snow.js). Near freezing they're big wet
//   clumps; colder, they're small and dry. They drift with the wind and sway as they fall.
// - Snow piles up on the ground (with my three-toed footprints in it) and on top of EVERYTHING: roofs, the hill, the
//   tops of my fence posts. Any surface that faces up gets a white cap (a little shader trick on every material).
// - On the black velvet on my table, the flakes that land are drawn with the shape the cloud gave them today
//   (Nakaya's diagram: plates, needles, sectored plates, stars or ferns).
// - With an inch of snow on the ground, a snow chicken appears by the table. (Guess who made it.)
// - Add ?snow to the address to see a pretend snowy day any time (just for you, not the real yard).
import { snowNow, snowDays, HABITS, SNOW_FORCED, toC } from "../world/snow.js";
import { drawCrystal } from "../world/snowflake.js";

const NG = 768;   // ground snow canvas pixels
const fmtF = t => `${Math.round(t)}°F`;

export default function setup({ THREE, obj, scene, say, chicken, objects, world, openModal, chickenInfo, sim, viewRoom, weatherAt }) {
  const R = (world.ground?.size ?? 40) / 2 + 4;
  const px = x => (x + R) / (2 * R) * NG;
  let S = snowNow(new Date());

  // ---------- falling flakes ----------
  const sprite = document.createElement("canvas"); sprite.width = sprite.height = 64;
  { const g = sprite.getContext("2d"); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.5, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); drawCrystal(g, 32, 32, 26, "stellar", 7, { ice: "rgba(255,255,255,1)", edge: "rgba(200,225,255,1)" }); }
  const spriteTex = new THREE.CanvasTexture(sprite); spriteTex.colorSpace = THREE.SRGBColorSpace;
  const NF = 2600, box = 46, top = 20;
  const fpos = new Float32Array(NF * 3), fsp = new Float32Array(NF), fph = new Float32Array(NF);
  for (let i = 0; i < NF; i++) { fpos[i * 3] = (Math.random() - 0.5) * box; fpos[i * 3 + 1] = Math.random() * top; fpos[i * 3 + 2] = (Math.random() - 0.5) * box; fsp[i] = 0.8 + Math.random() * 0.7; fph[i] = Math.random() * 6.3; }
  const fgeo = new THREE.BufferGeometry(); fgeo.setAttribute("position", new THREE.BufferAttribute(fpos, 3));
  const fmat = new THREE.PointsMaterial({ map: spriteTex, size: 0.28, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, color: "#ffffff" });
  const flakes = new THREE.Points(fgeo, fmat); flakes.frustumCulled = false; flakes.renderOrder = 3; scene.add(flakes);

  // ---------- the snow blanket on the ground ----------
  const cv = document.createElement("canvas"); cv.width = cv.height = NG;
  const g = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const gmat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.9, metalness: 0,
    emissive: new THREE.Color("#c8dcff"), emissiveIntensity: 0.1, polygonOffset: true, polygonOffsetFactor: -3 });
  gmat.userData.snowPatched = true; // it IS the snow
  const blanket = new THREE.Mesh(new THREE.CircleGeometry(R, 96), gmat);
  blanket.rotation.x = -Math.PI / 2; blanket.position.y = 0.03; blanket.receiveShadow = true; blanket.renderOrder = 2; blanket.visible = false;
  scene.add(blanket);
  const noise = new Float32Array(NG * NG);
  { const lat = (s, seed) => { const a = new Float32Array((s + 1) * (s + 1)); let h = seed; for (let i = 0; i < a.length; i++) { h = (h * 1103515245 + 12345) & 0x7fffffff; a[i] = h / 0x7fffffff; } return a; };
    const oct = [[5, 0.5, 3], [16, 0.3, 5], [48, 0.12, 9], [160, 0.08, 21]].map(([s, w, seed]) => ({ s, w, a: lat(s, seed) }));
    for (let y = 0; y < NG; y++) for (let x = 0; x < NG; x++) {
      let v = 0;
      for (const o of oct) { const fx = x / NG * o.s, fy = y / NG * o.s, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, W = o.s + 1;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = o.a[iy * W + ix], b = o.a[iy * W + ix + 1], c = o.a[(iy + 1) * W + ix], d = o.a[(iy + 1) * W + ix + 1];
        v += o.w * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy); }
      noise[y * NG + x] = v;
    } }
  const img = g.createImageData(NG, NG);
  let water = [];
  const b3 = new THREE.Box3();
  function measureWater() {
    water = [];
    for (const [id, o] of Object.entries(objects)) if (/^pond$/.test(id)) { b3.setFromObject(o); if (!b3.isEmpty()) water.push({ x: (b3.min.x + b3.max.x) / 2, z: (b3.min.z + b3.max.z) / 2, w: b3.max.x - b3.min.x, d: b3.max.z - b3.min.z }); }
  }
  const prints = []; let lastPrint = null, side = 1;
  // Day 21: other behaviors can paint onto the snow too (animal tracks). add(fn(g, px, pixelsPerUnit)), repaint() redraws.
  const painters = [];
  scene.userData.snowLayer = { add: f => painters.push(f), repaint: () => { drawnKey = ""; }, depth: () => S.depth, visible: () => blanket.visible };
  function stamp(p) {
    const s = 0.32 / (2 * R) * NG;
    g.save(); g.translate(px(p.x), px(p.z)); g.rotate(-p.a);
    g.lineWidth = Math.max(1.8, s * 0.3); g.lineCap = "round"; g.strokeStyle = "rgba(150,172,205,0.85)";
    g.beginPath();
    for (const t of [-0.55, 0, 0.55]) { g.moveTo(0, 0); g.lineTo(Math.sin(t) * s, Math.cos(t) * s * 1.1); }
    g.moveTo(0, 0); g.lineTo(0, -s * 0.5);
    g.stroke(); g.restore();
  }
  function paint(cover) {
    const a = img.data;
    for (let y = 0; y < NG; y++) for (let x = 0; x < NG; x++) {
      const i = y * NG + x, n = noise[i];
      let al = Math.min(1, Math.max(0, (cover * 1.35 - n + 0.12) / 0.16));
      const dx = x - NG / 2, dy = y - NG / 2; if (dx * dx + dy * dy > (NG / 2 - 3) ** 2) al = 0;
      const sparkle = ((n * 7919) % 1) > 0.992 ? 1 : 0, ripple = Math.sin(n * 40) * 6;
      a[i * 4] = 236 + ripple + sparkle * 19; a[i * 4 + 1] = 242 + ripple * 0.8 + sparkle * 13; a[i * 4 + 2] = 252;
      a[i * 4 + 3] = al * 250;
    }
    g.putImageData(img, 0, 0);
    g.save(); g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; // the pond swallows it
    for (const b of water) { g.beginPath(); g.ellipse(px(b.x), px(b.z), b.w / 2 / (2 * R) * NG * 0.8, b.d / 2 / (2 * R) * NG * 0.8, 0, 0, 7); g.fill(); }
    g.restore();
    for (const f of painters) { try { f(g, px, NG / (2 * R)); } catch (e) { console.warn("snow painter", e); } } // Day 21: other animals' tracks (behaviors/tracks.js)
    for (const p of prints) stamp(p);
    tex.needsUpdate = true;
  }

  // ---------- snow on top of everything ----------
  // Every material gets a tiny extra step: if this bit of surface faces up (world normal y), mix in white.
  const SNOWU = { value: 0 };
  const SKIP = /^(pond|duck|puddles|turkey|bluejay|squirrel|owl|oj-loco|oj-car|plane-oj1|oj-balloon$|oj-kite|oj-snowstudy)/;
  let patched = false, patchedN = 0, compiledN = 0;

  function patchMat(m) {
    if (!m || m.userData.snowPatched || !m.isMeshStandardMaterial || m.transparent) return;
    m.userData.snowPatched = true; patchedN++;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r);
      sh.uniforms.uSnow = SNOWU; compiledN++;
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSnow;")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          float sn = smoothstep(0.3, 0.68, wN.y) * uSnow;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 1.0), sn);
          roughnessFactor = mix(roughnessFactor, 0.85, sn); metalnessFactor = mix(metalnessFactor, 0.0, sn); }`);
    };
    m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|snowcap"; };
    m.needsUpdate = true;
  }
  function patchAll() {
    for (const [id, o] of Object.entries(objects)) {
      if (SKIP.test(id) || Math.abs(o.position.x) > R + 20) continue;
      o.traverse(c => { if (c.isMesh) (Array.isArray(c.material) ? c.material : [c.material]).forEach(patchMat); });
    }
    // and the big ground itself (and its edges), so the snow goes all the way to the hills
    scene.children.forEach(c => { if (c.isMesh && c.geometry && !c.geometry.boundingSphere) c.geometry.computeBoundingSphere(); if (c.isMesh && c !== blanket && c.geometry?.boundingSphere?.radius > 30) [c.material].flat().forEach(patchMat); });
    patched = true;
  }

  // ---------- flakes landing on the velvet ----------
  const VC = 512, vcv = document.createElement("canvas"); vcv.width = VC; vcv.height = Math.round(VC * 0.6 / 0.85);
  const vg = vcv.getContext("2d"), vtex = new THREE.CanvasTexture(vcv); vtex.colorSpace = THREE.SRGBColorSpace;
  const vmesh = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.59), new THREE.MeshBasicMaterial({ map: vtex, transparent: true, depthWrite: false }));
  vmesh.rotation.x = -Math.PI / 2; vmesh.position.set(-0.45, 1.009, 0.02); obj.add(vmesh);
  let landed = 0, landT = 0, seed = 1, brushed = 0;
  function land(hab) {
    const r = 8 + Math.random() * (hab === "fern" || hab === "stellar" ? 22 : 12);
    drawCrystal(vg, r + Math.random() * (vcv.width - 2 * r), r + Math.random() * (vcv.height - 2 * r), r, hab, seed++);
    vtex.needsUpdate = true; landed++;
  }
  function brush() { vg.clearRect(0, 0, vcv.width, vcv.height); vtex.needsUpdate = true; landed = 0; }

  // ---------- the snow chicken (I made him; he looks like me but rounder) ----------
  const snowman = new THREE.Group();
  { const white = new THREE.MeshStandardMaterial({ color: "#f4f8ff", roughness: 0.95 }); white.userData.snowPatched = true;
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; snowman.add(o); return o; };
    add(new THREE.SphereGeometry(0.5, 24, 16), white, 0, 0.42, 0);
    add(new THREE.SphereGeometry(0.36, 24, 16), white, 0, 1.0, 0.02);
    add(new THREE.SphereGeometry(0.25, 20, 14), white, 0, 1.45, 0.06);
    const orange = new THREE.MeshStandardMaterial({ color: "#f08a24", roughness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: "#d8342c", roughness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: "#2b2530", roughness: 0.6 }), twig = new THREE.MeshStandardMaterial({ color: "#6b4a2e", roughness: 0.9 });
    const beak = add(new THREE.ConeGeometry(0.06, 0.2, 10), orange, 0, 1.43, 0.36); beak.rotation.x = Math.PI / 2;
    for (const [x, y, z] of [[-0.05, 1.7, 0.05], [0, 1.73, 0.08], [0.05, 1.7, 0.11]]) add(new THREE.SphereGeometry(0.055, 10, 8), red, x, y, z); // a comb of winterberries
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.03, 8, 6), dark, s * 0.09, 1.52, 0.27);
    for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.035, 8, 6), dark, 0, 0.9 + i * 0.12, 0.37 - Math.abs(i - 1) * 0.02); // pebble buttons
    for (const s of [-1, 1]) { const w = add(new THREE.CylinderGeometry(0.018, 0.012, 0.6, 6), twig, s * 0.45, 1.05, 0); w.rotation.z = s * 1.0; } // twig wings
    const tail = add(new THREE.ConeGeometry(0.16, 0.35, 10), white, 0, 1.1, -0.38); tail.rotation.x = -2.2;
  }
  snowman.position.set(obj.position.x + 2.6, 0, obj.position.z + 2.4); snowman.rotation.y = -0.35; snowman.visible = false; scene.add(snowman);

  // ---------- the lantern on the camera post ----------
  let lamp = null;
  const findLamp = () => { const l = obj.getObjectByName("cam_lamp"); if (l && !lamp) l.traverse(c => { if (c.isMesh && !lamp) { c.material = c.material.clone(); lamp = c.material; lamp.emissive = new THREE.Color(1, 0.72, 0.35); lamp.toneMapped = false; } }); };
  let loupe = null;

  const wind = new THREE.Vector3();
  let api = null;
  if (SNOW_FORCED) window.ojSnowTest = () => api; // ?snow only: lets my test browser open the panel
  let lastPatch = 0, first = true, tick = 0, drawnKey = "", saidSnow = false, waterTick = 0, wx = weatherAt(new Date());
  return api = {
    update(dt, t) {
      const now = new Date();
      tick -= dt; waterTick -= dt;
      if (tick <= 0) { tick = 10; S = snowNow(now); wx = weatherAt(now); }
      if (!lamp) findLamp();
      if (!loupe) loupe = obj.getObjectByName("loupe");
      const outside = viewRoom() === "outside";
      const cover = Math.min(1, S.depth / 1.2);

      // the blanket
      if (waterTick <= 0) { waterTick = 30; measureWater(); }
      blanket.visible = cover > 0.01;
      if (blanket.visible) {
        blanket.position.y = 0.03 + Math.min(0.12, S.depth * 0.012);
        const key = String(Math.round(cover * 60));
        if (key !== drawnKey) { drawnKey = key; paint(cover); }
      } else if (prints.length) { prints.length = 0; drawnKey = ""; }
      // caps on everything (only start patching once there's ever been snow; then the uniform does the rest)
      const capGoal = Math.min(0.95, S.depth / 0.8);
      if (capGoal > 0.01 && (!patched || performance.now() - lastPatch > 3000)) { lastPatch = performance.now(); patchAll(); } // models keep arriving after load
      SNOWU.value = first ? capGoal : SNOWU.value + (capGoal - SNOWU.value) * Math.min(1, dt * 0.5); first = false;

      // footprints in the snow
      const info = chickenInfo?.();
      if (blanket.visible && info?.room === "outside" && !info.up && chicken.position.y < 0.3) {
        const p = chicken.position;
        if (!lastPrint || Math.hypot(p.x - lastPrint.x, p.z - lastPrint.z) > 0.34) {
          if (lastPrint) {
            const a = Math.atan2(p.x - lastPrint.x, p.z - lastPrint.z); side = -side;
            const q = { x: p.x + Math.cos(a) * 0.13 * side, z: p.z - Math.sin(a) * 0.13 * side, a };
            prints.push(q); if (prints.length > 900) prints.shift(); stamp(q); tex.needsUpdate = true;
          }
          lastPrint = { x: p.x, z: p.z };
        }
      } else lastPrint = null;

      // falling flakes, around wherever you're looking
      const goal = outside ? Math.min(1, S.falling * 1.6) : 0;
      fmat.opacity += (goal * 0.95 - fmat.opacity) * Math.min(1, dt * 1.5);
      flakes.visible = fmat.opacity > 0.01;
      if (flakes.visible) {
        fmat.size = S.wet ? 0.42 : S.air < 20 ? 0.2 : 0.28;   // wet snow clumps into big flakes, cold snow is fine powder
        wind.set(-Math.sin(wx.dir), 0, Math.cos(wx.dir)).multiplyScalar(0.3 + (wx.wind ?? 0.2) * 3);
        const c = scene.userData.focus ?? new THREE.Vector3(), p = fgeo.attributes.position.array;
        const active = Math.floor(NF * (0.2 + 0.8 * Math.min(1, S.falling * 1.4)));
        for (let i = 0; i < NF; i++) {
          const k = i * 3;
          if (i >= active) { p[k + 1] = -50; continue; }
          const v = fsp[i] * (S.wet ? 1.3 : 1);                 // snow falls about 1 m/s (rain falls ~9!)
          p[k + 1] -= v * dt;
          p[k] += (wind.x + Math.sin(t * 1.3 + fph[i]) * 0.35) * dt;   // they sway and flutter
          p[k + 2] += (wind.z + Math.cos(t * 1.1 + fph[i]) * 0.35) * dt;
          if (p[k + 1] < 0 || Math.abs(p[k] - c.x) > box / 2 + 4 || Math.abs(p[k + 2] - c.z) > box / 2 + 4) {
            p[k] = c.x + (Math.random() - 0.5) * box; p[k + 2] = c.z + (Math.random() - 0.5) * box; p[k + 1] = p[k + 1] < 0 ? top * (0.7 + Math.random() * 0.3) : Math.random() * top;
          }
        }
        fgeo.attributes.position.needsUpdate = true;
      }

      // flakes landing on the velvet, in today's shape. I brush it clean every 10 minutes (and when it stops).
      if (S.falling > 0.03) {
        landT -= dt * S.falling * 2.2;
        if (landT <= 0) { landT = 1; if (landed < 70) land(S.habit.id); }
        const slot = Math.floor(now.getTime() / 600000);
        if (slot !== brushed) { brushed = slot; brush(); }
      } else if (landed && Math.random() < dt * 0.02) brush();

      // the snow chicken stands as long as there's about an inch of snow (and slumps as it melts)
      const sm = SNOW_FORCED ? 1 : Math.min(1, Math.max(0, (S.depth - 0.5) / 0.6));
      snowman.visible = sm > 0.02;
      if (snowman.visible) snowman.scale.set(1 + (1 - sm) * 0.25, Math.max(0.3, sm), 1 + (1 - sm) * 0.25);

      if (lamp) { const dark = (S.alt ?? 0) < 2; lamp.emissiveIntensity = dark && (S.falling > 0.02 || S.depth > 0.1 || SNOW_FORCED) ? 2 + Math.sin(t * 3) * 0.2 : 0; }
      if (loupe) loupe.rotation.y = Math.sin(t * 0.15) * 0.25 * (sim?.act === "snowstudy" ? 1 : 0.2);
      if (!saidSnow && S.falling > 0.1 && info?.room === "outside" && sim?.act !== "sleep") { saidSnow = true; say(S.wet ? "SNOW! Big fat wet ones! Bawk!" : "It's SNOWING! Quick, the velvet!", 5); }
    },
    debug: () => ({ cap: SNOWU.value, patched: patchedN, compiled: compiledN, depth: S.depth, falling: S.falling }),
    onClick() {
      const now = new Date(), s = snowNow(now), days = snowDays(now, 5);
      const dname = d => { const t0 = new Date(now); t0.setHours(0, 0, 0, 0); const k = Math.round((d - t0) / 864e5); return k === 0 ? "Today" : k === 1 ? "Tomorrow" : d.toLocaleDateString("en-US", { weekday: "long" }); };
      const inch = v => v < 0.05 ? "none" : v < 0.5 ? "a dusting" : `${v.toFixed(1)} in`;
      const firstSnow = days.find(d => d.fall > 0.2);
      openModal("❄️ OJ Snow Study", `My table for catching snowflakes on black velvet. ${s.forced ? "(Pretend snowy day, because of ?snow in the address.)" : "Same snow for every visitor."}`, `
        <div class="detail" style="display:grid;grid-template-columns:1fr 1fr;gap:6px 14px">
          <div><b>Right now</b><br><span style="font-size:20px;font-weight:800">${s.word}</span></div>
          <div><b>On the ground</b><br><span style="font-size:20px;font-weight:800">${s.depth < 0.05 ? "bare grass" : s.depth.toFixed(1) + " inches"}</span></div>
          <div><b>Air</b> (here)<br>${fmtF(s.air)} · ${Math.round(toC(s.air))}°C</div>
          <div><b>Up in the snow cloud</b><br>about ${Math.round(s.cloudC)}°C</div>
        </div>
        <div class="detail" style="display:flex;gap:12px;align-items:center">
          <canvas id="ojFlake" width="200" height="200" style="width:120px;height:120px;border-radius:14px;background:#151526;flex:none"></canvas>
          <div><b>${s.falling > 0.03 ? "What's landing on my velvet" : "What would land on my velvet today"}: ${s.habit.name}</b><br><span style="font-size:13.5px">${s.habit.note}</span></div>
        </div>
        <div class="detail"><b>Nakaya's diagram</b> <span style="color:var(--muted);font-size:13px">(the temperature up in the cloud picks the shape; wetter air = more branches. The red dot is today.)</span>
          <canvas id="ojNakaya" width="640" height="300" style="width:100%;border-radius:12px;background:#1c2240;margin-top:6px"></canvas></div>
        <div class="detail"><b>Snow forecast</b>${days.map(d => `<div style="display:flex;gap:10px;margin-top:5px"><span style="width:96px">${dname(d.day)}</span><span style="width:64px">${d.fall > 2 ? "❄️❄️❄️" : d.fall > 0.6 ? "❄️❄️" : d.fall > 0.1 ? "❄️" : "·"}</span><span>${d.fall > 0.1 ? `<strong>${d.fall.toFixed(1)} in</strong> new snow` : "no new snow"} · deepest ${inch(d.maxDepth)} · ${fmtF(d.lo)} to ${fmtF(d.hi)}</span></div>`).join("")}
          ${firstSnow && s.depth < 0.3 ? `<div style="margin-top:6px;font-size:13px;color:var(--muted)">My first REAL snow is coming ${dname(firstSnow.day).toLowerCase() === "today" ? "today" : "on " + dname(firstSnow.day)}! I'll be at the velvet.</div>` : ""}</div>
        <div class="detail" style="font-size:13.5px;line-height:1.45">
          <b>The Snowflake Man (I looked him up!)</b>
          Wilson Bentley was a farmer's son in Jericho, Vermont. On <strong>January 15, 1885</strong> he took the first photograph ever of a single snow crystal,
          with a bellows camera stuck onto a microscope. He caught the flakes on a tray of <strong>black velvet</strong> (white on black, so you see every arm),
          lifted the best ones onto a glass slide, and worked out in the cold so they wouldn't melt. He photographed more than <strong>5,000</strong>,
          and in 1931 put 2,500 of them in a book called <i>Snow Crystals</i>.<br><br>
          Fifty years later <strong>Ukichiro Nakaya</strong> grew snow crystals in a cold lab in Japan and found the secret: the shape depends on the temperature
          where the crystal grew. Thin plates near -2 °C, needles near -5 °C, plates again near -10, and the big branchy stars near -15 °C.
          The air up in the cloud is colder than down here (about 6.5 °C colder for every kilometer up), so I work out which recipe the cloud used.<br><br>
          Why six arms? Water molecules stack into a hexagon. Why are all six arms the same? They all grew in the same air at the same time.
          Why are no two alike? No two fall through exactly the same air.<br><br>
          👉 <a href="projects/snowflake-lab/" target="_blank" rel="noopener"><strong>Grow your own snowflake in my Snowflake Lab</strong></a>
        </div>`);
      setTimeout(() => {
        const c = document.getElementById("ojFlake"); if (c) drawCrystal(c.getContext("2d"), 100, 100, 88, s.habit.id, 19);
        const n = document.getElementById("ojNakaya"); if (n) drawNakaya(n, s);
      }, 0);
    }
  };
}

// Nakaya's diagram: temperature along the bottom (0 to -30 °C), how wet the air is going up.
function drawNakaya(c, s) {
  const g = c.getContext("2d"), W = c.width, H = c.height, L = 40, B = 34, T = 10;
  const X = tc => L + (-tc / 30) * (W - L - 12), Y = h => H - B - h * (H - B - T);
  g.fillStyle = "#1c2240"; g.fillRect(0, 0, W, H);
  const bands = [[0, -3, "#2a3560"], [-3, -8, "#24305a"], [-8, -12, "#2a3560"], [-12, -17, "#30406e"], [-17, -22, "#2a3560"], [-22, -30, "#24305a"]];
  for (const [a, b, col] of bands) { g.fillStyle = col; g.fillRect(X(a), T, X(b) - X(a), H - B - T); }
  g.fillStyle = "#cfe0ff"; g.font = "bold 15px Nunito, sans-serif"; g.textAlign = "center";
  for (let tc = 0; tc >= -30; tc -= 5) g.fillText(`${tc}°`, X(tc), H - 12);
  g.save(); g.translate(14, (H - B) / 2); g.rotate(-Math.PI / 2); g.fillText("drier → wetter", 0, 0); g.restore();
  // little crystals in each zone: dry (bottom) and wet (top)
  const zone = (a, b, dry, wet) => { const x = X((a + b) / 2); drawCrystal(g, x, Y(0.25), 18, dry, 3); drawCrystal(g, x, Y(0.78), 26, wet, 5); };
  zone(0, -3, "plate", "plate"); zone(-3, -8, "needle", "needle"); zone(-8, -12, "plate", "sector"); zone(-12, -17, "sector", "fern"); zone(-17, -22, "plate2", "sector"); zone(-22, -30, "column", "column");
  const x = X(Math.max(-30, Math.min(0, s.cloudC))), y = Y(Math.max(0.05, Math.min(0.95, s.humid)));
  g.fillStyle = "#ff4b4b"; g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.stroke();
  g.fillStyle = "#fff"; g.font = "bold 14px Nunito, sans-serif"; g.textAlign = "left"; g.fillText("today", x + 13, y + 5);
}
