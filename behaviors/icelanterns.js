// OJ Ice Lanterns (Day 23): a ring of ice lanterns on flat stones, and tonight's bucket freezing on the stump.
// Everything comes from world/icelantern.js on the clock: which lanterns exist, how thick (and how melted) their walls are,
// what I froze into them, how cloudy they are, and when the tea lights are lit. ?lanterns = a pretend full ring, lit.
import { lanternsAt, slotPos, RING, READY, ADDINS, STEFAN, hoursToReady } from "../world/icelantern.js";

const FORCE = typeof location !== "undefined" && /[?&]lanterns\b/.test(location.search);
const CM = 0.34 / 12;           // world units per cm (a 12 cm bucket radius = 0.34 here)
const H = 0.62;                 // lantern height in world units

function fakeState() {
  const now = new Date(), ids = ["berries", "pine", "leaf", "feather", "orange", "cranberry"];
  const lanterns = [];
  for (let i = 0; i < 8; i++) lanterns.push({ id: "f" + i, slot: i, born: new Date(now - (8 - i) * 86400000), set: new Date(now - (9 - i) * 86400000), wall: 1 + i * 0.45, height: 0.8 + i * 0.025, clarity: 0.35 + (i % 4) * 0.18, addins: [ids[i % 6], ids[(i + 2) % 6]].slice(0, 1 + i % 2), lit: true, flame: 1 });
  return { lanterns, bucket: { out: new Date(now - 3 * 3600000), S: 0.3, wall: 1.4, top: 1.6, bottom: 0.8, ready: false }, lit: true, flame: 1, lightAt: now, air: 24, word: "8 ice lanterns, lit (pretend)" };
}

export default function setup({ THREE, obj, scene, world, openModal, say }) {
  const ox = obj.position.x, oz = obj.position.z;
  const root = new THREE.Group(); root.name = "ice-lantern-ring"; scene.add(root);
  // a soft round glow, drawn once and shared by every lit lantern
  const gc = document.createElement("canvas"); gc.width = gc.height = 64;
  const g2 = gc.getContext("2d"), grd = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,200,120,0.9)"); grd.addColorStop(0.35, "rgba(255,160,70,0.35)"); grd.addColorStop(1, "rgba(255,140,60,0)");
  g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(gc);
  const light = new THREE.PointLight(0xffa860, 0, 8, 1.6); light.position.set(RING.x, 0.7, RING.z); root.add(light);

  const candleMat = new THREE.MeshStandardMaterial({ color: 0xf3ead2, roughness: 0.6 });
  const cupMat = new THREE.MeshStandardMaterial({ color: 0xbfc5c9, roughness: 0.35, metalness: 0.6 });
  const flameGeo = new THREE.ConeGeometry(0.03, 0.12, 8); flameGeo.translate(0, 0.06, 0);
  const addMats = {}; for (const a of ADDINS) addMats[a.id] = new THREE.MeshStandardMaterial({ color: a.color, roughness: 0.6 });

  // one lantern = a cup of ice (a lathe), a cloudy inner skin, a tea light, a flame, a glow, and the things frozen in the wall
  function cupGeo(wall, h, bottom) {
    const ro0 = 0.34, ro1 = 0.29, w = Math.max(0.02, wall), ri0 = Math.max(0.05, ro0 - w), ri1 = Math.max(0.05, ro1 - w);
    const pts = [[0, bottom], [ri0, bottom], [ri1, h], [ro1 - w * 0.15, h + 0.012], [ro1, h], [ro0, 0.02], [ro0 - 0.02, 0], [0, 0]].map(p => new THREE.Vector2(p[0], p[1]));
    return new THREE.LatheGeometry(pts, 28);
  }
  const pool = [];
  function makeLantern() {
    const g = new THREE.Group();
    const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfe2f5, transparent: true, opacity: 0.36, roughness: 0.06, metalness: 0.05, emissive: 0xffa24a, emissiveIntensity: 0, depthWrite: false, side: THREE.DoubleSide });
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fb, transparent: true, opacity: 0.3, roughness: 0.9, emissive: 0xffb060, emissiveIntensity: 0, depthWrite: false, side: THREE.DoubleSide });
    const shell = new THREE.Mesh(cupGeo(0.09, H, 0.05), iceMat); shell.renderOrder = 2;
    const cloud = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, H * 0.9, 24, 1, true), cloudMat); cloud.position.y = H * 0.48; cloud.renderOrder = 1;
    const candle = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), cupMat);
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 16), candleMat); wax.position.y = 0.031;
    const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffc46b })); flame.position.y = 0.04;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    glow.scale.set(1.25, 1.25, 1); glow.position.y = 0.32;
    candle.add(cup, wax, flame); candle.position.y = 0.06;
    const bits = new THREE.Group();
    g.add(shell, cloud, candle, glow, bits);
    g.userData = { shell, cloud, candle, flame, glow, bits, iceMat, cloudMat, key: "", phase: Math.random() * 10 };
    root.add(g); return g;
  }
  for (let i = 0; i < 8; i++) pool.push(makeLantern());

  function frozenIn(bits, addins, wall, h, seed) {
    bits.clear();
    let s = seed; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const rMid = 0.32 - wall * CM * 0.5;
    addins.forEach((id, k) => {
      const n = id === "berries" || id === "cranberry" ? 9 : id === "orange" ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, y = 0.12 + r() * (h - 0.25);
        let m;
        if (id === "berries" || id === "cranberry") m = new THREE.Mesh(new THREE.SphereGeometry(id === "berries" ? 0.022 : 0.03, 8, 6), addMats[id]);
        else if (id === "pine") { m = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.1, 5), addMats[id]); m.rotation.z = (r() - 0.5) * 0.8; }
        else if (id === "leaf" || id === "feather") { m = new THREE.Mesh(new THREE.BoxGeometry(id === "leaf" ? 0.08 : 0.025, id === "leaf" ? 0.1 : 0.13, 0.006), addMats[id]); m.rotation.z = (r() - 0.5) * 1.5; }
        else { m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 14), addMats[id]); m.rotation.x = Math.PI / 2; }
        const rr = rMid * (1 - (h - y) * 0.0) - (y / h) * 0.05;
        m.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); m.lookAt(0, y, 0);
        if (id === "pine") m.rotateX(Math.PI / 2);
        bits.add(m);
      }
    });
  }

  // tonight's bucket, sitting on the stump
  const bucket = new THREE.Group();
  const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xb8c3c9, roughness: 0.35, metalness: 0.55, side: THREE.DoubleSide }));
  pail.position.y = 0.2;
  const pailBase = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), pail.material); pailBase.rotation.x = -Math.PI / 2; pailBase.position.y = 0.005;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 6, 28), pail.material); rim.rotation.x = Math.PI / 2; rim.position.y = 0.4;
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.21, 28), new THREE.MeshStandardMaterial({ color: 0x3d6f8c, roughness: 0.1, metalness: 0.2 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.37;
  const iceCap = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.21, 28), new THREE.MeshStandardMaterial({ color: 0xe6f3fa, roughness: 0.3, transparent: true, opacity: 0 }));
  iceCap.rotation.x = -Math.PI / 2; iceCap.position.y = 0.372;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.008, 5, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.5, roughness: 0.4 }));
  handle.position.y = 0.4; handle.rotation.y = 0.4;
  bucket.add(pail, pailBase, rim, water, iceCap, handle); bucket.visible = false;
  root.add(bucket);
  let stumpOk = false;

  let st = null, last = -1e9;
  function refresh() {
    st = FORCE ? fakeState() : lanternsAt(new Date());
    const bySlot = new Map(st.lanterns.map(L => [L.slot, L]));
    pool.forEach((g, i) => {
      const L = bySlot.get(i), u = g.userData;
      g.visible = !!L; if (!L) return;
      const [x, z] = slotPos(i); g.position.set(x, 0.08, z);
      const h = H * L.height, key = L.id + "|" + L.wall.toFixed(1) + "|" + h.toFixed(2);
      if (u.key !== key) {
        u.key = key;
        u.shell.geometry.dispose(); u.shell.geometry = cupGeo(L.wall * CM, h, Math.max(0.03, L.wall * CM * 0.6));
        const wi = L.wall * CM;
        u.cloud.geometry.dispose(); u.cloud.geometry = new THREE.CylinderGeometry(0.29 - wi * 0.9, 0.34 - wi * 0.9, h * 0.88, 24, 1, true); u.cloud.position.y = h * 0.47;
        u.cloudMat.opacity = 0.05 + (1 - L.clarity) * 0.32;
        // a melting lantern leans a little
        g.rotation.set(L.height < 0.8 ? (0.8 - L.height) * 0.4 : 0, i * 0.7, 0);
        frozenIn(u.bits, L.addins, L.wall, h, i * 97 + L.wall | 0);
      }
      u.lit = L.lit; u.flameAmt = L.flame;
    });
    // the bucket
    if (!stumpOk) { const s = obj.getObjectByName("ice_stump_top"); if (s) { obj.updateMatrixWorld(true); const p = new THREE.Vector3(); s.getWorldPosition(p); bucket.position.copy(p); stumpOk = true; } }
    bucket.visible = !!st.bucket && stumpOk;
    if (st.bucket) { iceCap.material.opacity = Math.min(0.95, st.bucket.top / READY * 0.95); iceCap.geometry.dispose(); iceCap.geometry = new THREE.RingGeometry(Math.max(0.005, 0.21 - st.bucket.top * CM * 1.6), 0.21, 28); }
    if (world?.spots) world.spots.icelanterns = [+(RING.x).toFixed(2), +(RING.z - RING.r - 0.9).toFixed(2)];
    world._iceLanterns = { count: st.lanterns.length, lit: st.lit, bucketReady: !!st.bucket?.ready, bucket: !!st.bucket };
  }

  return {
    update(dt, t) {
      const now = performance.now();
      if (now - last > 5000) { last = now; refresh(); }
      if (!st) return;
      let litN = 0;
      for (const g of pool) {
        if (!g.visible) continue;
        const u = g.userData, f = u.lit ? u.flameAmt : 0;
        // a tea light flickers: a slow sway and a fast shiver, and the ice glows with it
        const flick = f * (0.82 + Math.sin(t * 7.3 + u.phase) * 0.08 + Math.sin(t * 17.1 + u.phase * 3) * 0.06 + Math.sin(t * 2.1 + u.phase) * 0.04);
        u.flame.visible = f > 0.02; u.flame.scale.set(1, 0.6 + flick * 0.6, 1);
        u.flame.rotation.z = Math.sin(t * 3 + u.phase) * 0.12;
        u.iceMat.emissiveIntensity = flick * 0.55; u.cloudMat.emissiveIntensity = flick * 0.9;
        u.glow.material.opacity = flick * 0.55;
        if (f > 0.02) litN++;
      }
      light.intensity = litN ? (1 + litN * 0.45) * (0.9 + Math.sin(t * 6.1) * 0.05) : 0;
    },
    onClick() {
      const s = FORCE ? fakeState() : lanternsAt(new Date());
      const fmt = d => d.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
      const name = id => ADDINS.find(a => a.id === id)?.name ?? id;
      const b = s.bucket;
      const cNow = (s.air - 32) * 5 / 9;
      const left = b ? hoursToReady(b.S, Math.min(cNow, -2)) : 0;
      const rows = s.lanterns.slice().sort((a, b) => b.born - a.born).map(L => `<li><b>${L.born.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</b>: walls ${L.wall.toFixed(1)} cm${L.wall < 1.2 ? " (thin! melting)" : ""}, ${L.clarity > 0.7 ? "clear as a window" : L.clarity > 0.45 ? "clear outside, cloudy inside" : "cloudy and bubbly"}, with ${L.addins.map(name).join(" and ")} frozen in.</li>`).join("");
      openModal("🏮 OJ Ice Lanterns", "Buckets of water, a cold night, and a tea light · Day 23",
        `<p><b>${s.lanterns.length ? `${s.lanterns.length} lantern${s.lanterns.length > 1 ? "s" : ""} in the ring${s.lit ? ", and they're LIT" : ""}.` : "No lanterns right now. It's been too warm. They melted. (I said goodbye.)"}</b> It's ${Math.round(s.air)} °F.
        ${s.lit ? "I lit the tea lights at sunset. They burn about 4 hours." : s.lanterns.length ? `I light them at sunset (about ${s.lightAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}).` : ""}</p>
        ${b ? `<p class="secLabel">TONIGHT'S BUCKET (on the stump since ${fmt(b.out)})</p>
        <p>Ice on the walls: <b>${b.wall.toFixed(1)} cm</b>, on top: ${b.top.toFixed(1)} cm, on the bottom: ${b.bottom.toFixed(1)} cm (the stump keeps the bottom warmer). ${b.ready ? "<b>Ready!</b> When it's light I'll flip it out." : `I pour it out at ${READY} cm (about an inch).${isFinite(left) && left > 0 ? ` At about ${Math.round(Math.min(cNow, -2) * 9 / 5 + 32)} °F that's roughly ${Math.round(left)} more freezing hours.` : ""}`}</p>` : `<p>No bucket out. I only fill one on evenings when the night's going to freeze (29 °F or colder).</p>`}
        ${rows ? `<p class="secLabel">THE RING</p><ul>${rows}</ul>` : ""}
        <p class="secLabel">HOW A BUCKET BECOMES A LANTERN</p>
        <p>Water freezes from the <b>outside in</b>: the top first, then the walls, the bottom last. When the walls are about an inch thick you flip the bucket, let it sit 15 minutes (or pour warm water from my kettle on it) and it slides out. Knock a hole in the top ice, pour out the water in the middle, and there's a cup made of ice. Put a candle in it.</p>
        <p><b>Stefan's law</b> (Josef Stefan, 1891): ice gets thicker with the <b>square root</b> of the cold it has soaked up. Count the <i>freezing degree-days</i> (degrees below 0 °C × days). Ice ≈ ${STEFAN.ALPHA} × √(degree-days) cm for my bucket. So the first centimeter comes fast and every next one is slower, because the heat has to get out THROUGH the ice that's already there. Ice is a blanket for the water under it.</p>
        <p><b>Why the inside is cloudy:</b> water has air dissolved in it, and ice has no room for it. The freezing front pushes the air (and anything else) ahead of it, inward, until it's trapped where the fronts meet. So the outside is clear and the middle is bubbly. Freeze slowly (just below freezing) and it's clearer. Freeze from ONE side only (insulate the walls) and you get perfectly clear ice: that's how they make cocktail ice!</p>
        <p class="secLabel">MAKE YOUR OWN</p>
        <p><a href="projects/ice-lantern-workshop/" target="_blank"><b>🧊 Ice Lantern Workshop</b></a>: pick a bucket and a night, freeze it (watch the ice grow and the bubbles get pushed in), and decide when to tip it out. Too soon and it collapses. Too late and it's a solid block.</p>`);
      say(s.lit ? "Look at them glow. Ice and fire, best friends." : b ? `My bucket's at ${b.wall.toFixed(1)} centimeters. Not yet. Patience, chicken.` : s.lanterns.length ? "They're lanterns. They're also melting. Don't tell them." : "Too warm for ice tonight. I'll wait.", 3);
    }
  };
}
