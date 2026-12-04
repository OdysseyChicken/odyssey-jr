// Biscuit's Shed (Day 22). Lays the spur off the main line (with a little ground-frame lever at the turnout) and the
// short shed road off the turntable, swings the big doors on the clock in world/shed.js, lights the windows and lamps
// at night, and breathes a thin wisp of smoke out of the smoke jack while her fire is banked (more when the steam
// raiser is waking it up at 4 am). Click for the shed's night timetable.
import { shedAt, spurPoints, T, TT_R, SHED, PARK, EVENING, MORNING, shedTimes, S_TURNOUT } from "../world/shed.js";
import { trackAt, GAUGE } from "../world/rail.js";

export default function setup({ THREE, obj, scene, say, texFor, openModal }) {
  // ---------- track ----------
  const stoneTex = texFor("stone", 1, 1)?.clone(); if (stoneTex) { stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.needsUpdate = true; }
  const ballastMat = new THREE.MeshStandardMaterial({ color: "#b8ad9c", map: stoneTex, roughness: 1, side: THREE.DoubleSide });
  const tieMat = new THREE.MeshStandardMaterial({ color: "#8a6648", map: texFor("wood", 1, 0.3), roughness: 0.9 });
  const railMat = new THREE.MeshStandardMaterial({ color: "#8e8f96", metalness: 0.35, roughness: 0.4 });
  function lay(points, clipR = 0) {
    // points: [{x,z}], clipped where they enter the turntable pit
    let pts = points.filter(p => Math.hypot(p.x - T.x, p.z - T.z) > clipR);
    const dense = []; // resample every 0.25
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
      for (let k = 0; k < n; k++) dense.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
    }
    dense.push(pts[pts.length - 1]);
    for (let i = 0; i < dense.length; i++) { const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)]; dense[i].yaw = Math.atan2(b.x - a.x, b.z - a.z); }
    const side = (p, off) => [p.x + Math.cos(p.yaw) * off, p.z - Math.sin(p.yaw) * off];
    { // ballast ribbon
      const pos = [], uv = [], idx = [];
      dense.forEach((p, i) => { const a = side(p, -0.95), b = side(p, 0.95); pos.push(a[0], 0.026, a[1], b[0], 0.026, b[1]); uv.push(0, i * 0.13, 1, i * 0.13); if (i < dense.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, ballastMat); m.receiveShadow = true; scene.add(m);
    }
    { // sleepers
      const every = Math.max(1, Math.round(0.55 / 0.25)), list = dense.filter((_, i) => i % every === 0);
      const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(1.45, 0.08, 0.24), tieMat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      list.forEach((p, i) => { q.setFromAxisAngle(up, p.yaw); m4.compose(new THREE.Vector3(p.x, 0.07, p.z), q, one); ties.setMatrixAt(i, m4); });
      ties.receiveShadow = ties.castShadow = true; scene.add(ties);
    }
    for (const s of [-1, 1]) { // rails
      const c = new THREE.CatmullRomCurve3(dense.map(p => { const [x, z] = side(p, s * GAUGE / 2); return new THREE.Vector3(x, 0.12, z); }));
      const r = new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(8, dense.length), 0.045, 6, false), railMat); r.castShadow = true; scene.add(r);
    }
  }
  lay(spurPoints(), TT_R - 0.05);
  const doorZ = SHED.z + 3.7;
  lay([{ x: T.x, z: T.z - TT_R + 0.02 }, { x: T.x, z: doorZ - 0.2 }], 0);
  { // the ground frame at the turnout: a little wooden box with a lever (white with a red tip) that throws the points
    const p = trackAt(S_TURNOUT + 1.5), g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: "#7d5a3c", map: texFor("wood", 1, 0.3), roughness: 0.9 });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.8), wood)); g.children[0].position.y = 0.125;
    const lev = new THREE.Group(); lev.position.set(0, 0.25, 0); g.add(lev);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), new THREE.MeshStandardMaterial({ color: "#f2efe6", roughness: 0.6 })); bar.position.y = 0.45; lev.add(bar);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.09), new THREE.MeshStandardMaterial({ color: "#c83a2a", roughness: 0.5 })); tip.position.y = 0.9; lev.add(tip);
    g.position.set(p.x + Math.cos(p.yaw) * 1.55, 0, p.z - Math.sin(p.yaw) * 1.55); g.rotation.y = p.yaw; g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g); var lever = lev;
  }

  // ---------- doors, glow, smoke ----------
  let ok = false, doorL, doorR, jack, winMats = [], lampMats = [], raiserMat;
  function init() {
    doorL = obj.getObjectByName("door_L"); doorR = obj.getObjectByName("door_R"); jack = obj.getObjectByName("jack_top");
    if (!doorL || !doorR || !jack) return false;
    obj.traverse(o => {
      if (!o.isMesh) return; const n = o.material?.name || "";
      if (n.startsWith("sh_win")) { o.material = winMats[0] ?? o.material.clone(); winMats[0] = o.material; }
      else if (n.startsWith("sh_lamp")) { o.material = lampMats[0] ?? o.material.clone(); lampMats[0] = o.material; }
      else if (n.startsWith("sh_raiser")) { o.material = o.material.clone(); raiserMat = o.material; }
    });
    return (ok = true);
  }
  const puffMat = new THREE.MeshStandardMaterial({ color: "#d8d4ce", emissive: "#4a4744", roughness: 1, transparent: true, opacity: 0.6, depthWrite: false });
  const puffGeo = new THREE.SphereGeometry(0.4, 8, 6), puffs = [];
  for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(puffGeo, puffMat.clone()); m.visible = false; m.userData = { age: 9, life: 1 }; scene.add(m); puffs.push(m); }
  let pi = 0, puffT = 0, open = -1, S = null, tick = 0, lastPhase = "";
  const wp = new THREE.Vector3();
  const nameOf = { "banked": "asleep, fire banked", "raising steam": "being woken up (raising steam)", "to the shed": "running light engine to her shed", "turning": "turning on the turntable", "backing in": "backing into her shed", "rolling out": "rolling out of her shed", "to the platform": "backing down to the platform", "hose on": "on the turntable, hose going on", "hose off": "on the turntable, hose coming off", "doors": "waiting for the doors", "banking": "settling down for the night", "uncouple": "uncoupling from her cars" };

  return {
    update(dt, t) {
      if (!ok && !init()) return;
      if ((tick -= dt) <= 0 || open < 0) { tick = 0.2; S = shedAt(); }
      // doors: world/shed.js says how open they should be; between moves they're shut at night, open in the day
      const want = S ? S.doors : 1;
      if (open < 0) open = want; // first frame: no swinging on page load
      open += (want - open) * Math.min(1, dt * 4);
      doorL.rotation.y = -Math.PI / 2 * 0.95 * open; doorR.rotation.y = Math.PI / 2 * 0.95 * open;
      if (lever) lever.rotation.x += (((S && (S.phase === "to the shed" || S.phase === "to the platform" || S.phase === "uncouple")) ? -0.6 : 0.6) - lever.rotation.x) * Math.min(1, dt * 2);
      // glow at night (and the steam raiser's lamp from 4 am)
      const h = new Date().getHours() + new Date().getMinutes() / 60, dark = h < 7.3 || h > 16.7;
      if (winMats[0]) winMats[0].emissiveIntensity = dark ? (S?.raising ? 2.2 : S?.asleep ? 0.9 : 1.6) : 0.15;
      if (lampMats[0]) lampMats[0].emissiveIntensity = dark ? 3 : 0.3;
      if (raiserMat) raiserMat.emissiveIntensity = S?.raising ? 2.5 + Math.sin(t * 3) * 0.3 : 0;
      // smoke out of the smoke jack while she's in the shed (thin when banked, thicker while steam's being raised)
      if (S?.asleep || S?.phase === "banking" || (S?.phase === "doors" && S.pose && S.pose.z < T.z - 2)) {
        puffT -= dt;
        if (puffT <= 0) {
          puffT = S.raising ? 0.7 + Math.random() * 0.5 : 2.4 + Math.random() * 1.6;
          const p = puffs[pi++ % puffs.length]; jack.getWorldPosition(wp); p.position.copy(wp); p.visible = true;
          p.userData = { age: 0, life: S.raising ? 4 : 5.5, big: S.raising ? 1.4 : 0.8 };
          p.material.color.set(S.raising ? "#8f8a86" : "#d8d4ce");
        }
      }
      for (const p of puffs) {
        const u = p.userData; if (u.age >= u.life) { p.visible = false; continue; }
        u.age += dt; const k = u.age / u.life;
        p.position.y += dt * 0.6; p.position.x += dt * 0.35;
        p.scale.setScalar((0.3 + k * 1.4) * u.big); p.material.opacity = 0.55 * (1 - k) * (1 - k);
      }
      if (S && S.phase !== lastPhase) {
        if (S.phase === "turning") say("Biscuit's turning herself round on the turntable! (Vacuum motor. Hssss.)", 4);
        lastPhase = S.phase;
      } else if (!S) lastPhase = "";
    },
    onClick() {
      const s = shedAt(), now = s ? nameOf[s.phase] ?? s.phase : "out at work on the main line";
      const fmt = l => l.map(x => `${x.k} ${Math.round(x.dur)}s`).join(" → ");
      openModal("🚂 Biscuit's Shed", `OJ Rail · engine shed and turntable · Day 22 · right now Biscuit is ${now}`,
        `<p><b>Biscuit used to sleep at the platform in the frost.</b> Not any more. Every night at <b>${shedTimes.evening}</b> (after the last train) she leaves her cars at Coop Junction, runs light engine round the west side, takes the spur at the little ground frame, and rolls onto the <b>turntable</b>.</p>
        <p>She turns HERSELF: a hose from her <b>vacuum ejector</b> plugs into a little vacuum motor on the table (lots of British turntables worked that way, made by Ransomes &amp; Rapier and Cowans Sheldon). Then she backs into the shed, bunker first, so her chimney sleeps right under the <b>smoke jack</b> and in the morning she rolls out chimney-first.</p>
        <p>In the daytime the table's empty and it's an <b>Armstrong</b> turntable: lean on a push bar and walk. Click it and it goes round. It's balanced on its middle pivot, so even I can do it.</p>
        <p class="secLabel">HER NIGHT</p>
        <p>🌙 <b>${shedTimes.evening}</b> ${fmt(EVENING)}<br>🔥 all night: fire <b>banked</b> (pushed up under the firehole, a few fresh shovels, damper nearly shut): it smoulders instead of going out. A thin wisp from the jack.<br>🏮 <b>${shedTimes.raiser}</b> the steam raiser comes with his lamp and wakes the fire. Raising steam takes HOURS (from cold it's 3 to 7).<br>🌅 <b>${shedTimes.morning}</b> ${fmt(MORNING)}<br>🚉 6:45 her cars, her platform, the 7:00.</p>
        <p class="secLabel">IN THE SHED</p>
        <p>An <b>inspection pit</b> between the rails (you stand IN it to oil underneath), oil cans on the bench, fire irons (the long clinker shovel, the rake and the dart), a sand bucket, a coal heap, an ash heap outside, and a water butt. I fill the oil cans in the afternoons.</p>`);
      say(s?.asleep ? "Shh! She's asleep. Look at that little wisp." : "My engine shed! Biscuit sleeps here now. No more frost on her boiler.", 4);
    }
  };
}
