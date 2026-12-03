// OJ Track Post (Day 21, my first real snow): reading who went by in the night.
// - Paints every visitor's trail into the snow on my ground (world/tracks.js decides who came and when, the same for
//   everyone). A trail only shows if there was snow to print in when it was made, and new snow fills it back in
//   (softened, then a ghost, then gone). Morning regulars walk their trail bit by bit in real time.
// - The slate on my post gets chalked with tonight's visitors (a little drawing of each pattern + what I think).
// - It moves the "tracking" spot onto a fresh trail, so when I go tracking I really stand on somebody's prints.
// - Click the post: the whole tracking report, and a link to my game, Who Went By?
// - ?snow shows today's trails as if they were all fresh.
import { nightTrails, trailState, drawTrail, drawPrint, trailPrints, ANIMALS, IN } from "../world/tracks.js";
import { snowAt, SNOW_FORCED } from "../world/snow.js";

const fmtT = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export default function setup({ THREE, obj, scene, world, openModal, say, sim }) {
  let day = "", trails = [], states = [], key = "", hooked = false, tick = 0;
  const snowState = (t, now) => SNOW_FORCED ? { vis: 1, upto: 1, word: "fresh (pretend)" } : trailState(t, now, snowAt);

  // ---------- the chalk slate ----------
  const W = 640, H = 436, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const cg = cv.getContext("2d"), ctex = new THREE.CanvasTexture(cv); ctex.colorSpace = THREE.SRGBColorSpace;
  const slate = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.71), new THREE.MeshBasicMaterial({ map: ctex, transparent: true, depthWrite: false }));
  slate.position.set(0, 1.3 + 0.343 * 0.03, 0.94 * 0.03 + 0.0); slate.rotation.x = -0.35; obj.add(slate);
  function chalk(now) {
    cg.clearRect(0, 0, W, H);
    cg.fillStyle = "rgba(240,240,230,0.92)"; cg.strokeStyle = "rgba(240,240,230,0.92)";
    cg.font = "bold 34px 'Nunito', 'Comic Sans MS', sans-serif"; cg.textAlign = "center";
    const seen = []; const done = new Set();
    trails.forEach((t, i) => { const s = states[i]; if (s.vis > 0.05 && !done.has(t.kind)) { done.add(t.kind); seen.push({ t, s }); } });
    cg.fillText(seen.length ? "IN THE SNOW TODAY" : snowAt(now).depth > 0.15 ? "NO TRACKS YET" : "NO SNOW, NO TRACKS", W / 2, 44);
    cg.font = "26px 'Nunito', 'Comic Sans MS', sans-serif";
    const cols = 2, rowH = 74;
    seen.slice(0, 10).forEach(({ t, s }, k) => {
      const x = 24 + (k % cols) * (W / 2), y = 74 + Math.floor(k / cols) * rowH;
      // a little chalk sample of the pattern, going left to right
      const A = ANIMALS[t.kind];
      cg.save(); cg.beginPath(); cg.rect(x, y, 120, rowH - 8); cg.clip();
      const sc = t.kind === "owl" ? 1.2 : Math.min(9, 120 / (A.stride * 1.6 + A.len * 2));
      const sample = trailPrints(t.kind, t.kind === "owl" ? [[0, 0], [0, 0.1]] : [[-200, 0], [200, 0]], "slate" + t.kind);
      cg.translate(x + 60, y + (rowH - 8) / 2);
      for (const p of sample.prints) if (Math.abs(p.x * sc) < 70) drawPrint(cg, { ...p, a: t.kind === "owl" ? Math.PI : p.a }, sc, "rgba(240,240,230,0.9)");
      if (sample.drag.length) { cg.globalAlpha = 0.5; cg.lineWidth = 1.5; cg.beginPath(); sample.drag.forEach(([px, py], i) => i ? cg.lineTo(px * sc, py * sc) : cg.moveTo(px * sc, py * sc)); cg.stroke(); }
      cg.restore();
      cg.textAlign = "left"; cg.fillStyle = `rgba(240,240,230,${0.45 + 0.5 * s.vis})`;
      cg.fillText(`${A.icon} ${t.kind === "chicken" ? "me" : t.who}`, x + 128, y + 30);
      cg.font = "20px 'Nunito', 'Comic Sans MS', sans-serif"; cg.fillText(s.word, x + 128, y + 56); cg.font = "26px 'Nunito', 'Comic Sans MS', sans-serif";
      cg.fillStyle = "rgba(240,240,230,0.92)";
    });
    ctex.needsUpdate = true;
  }

  // ---------- trails in the snow ----------
  function painter(g, px, ppu) {
    const s = ppu * IN; // pixels per inch on the snow canvas
    g.save(); g.translate(px(0), px(0));
    trails.forEach((t, i) => {
      const st = states[i]; if (!st || st.vis <= 0.02 || st.upto <= 0) return;
      // tiny feet would vanish at this size, so I draw the small ones a bit chunkier (stride stays true)
      const boost = { mouse: 3.2, jay: 2.6, squirrel: 2, rabbit: 2, chicken: 1.3, duck: 1.4, fox: 1.8, cat: 1.9, turkey: 1.3, deer: 1.3 }[t.kind] ?? 1;
      const big = boost === 1 ? t : { ...t, prints: t.prints.map(p => ({ ...p, size: (p.size ?? 1) * boost })) };
      drawTrail(g, big, s, `rgba(92,118,170,${(0.95 * st.vis).toFixed(3)})`, st.upto);
    });
    g.restore();
  }

  function refresh(now) {
    const k = now.toLocaleDateString("en-CA");
    if (k !== day) { day = k; trails = nightTrails(now); }
    states = trails.map(t => snowState(t, now));
    const nk = states.map(s => `${Math.round(s.vis * 10)}.${Math.round(s.upto * 20)}`).join(",");
    if (nk !== key) {
      key = nk; chalk(now);
      scene.userData.snowLayer?.repaint();
      // the tracking spot: stand on the freshest trail that's out (prefer the exciting ones)
      const rank = { owl: 5, fox: 5, deer: 5, rabbit: 4, cat: 4, mouse: 3, turkey: 2, squirrel: 2, jay: 1, duck: 1 };
      const best = trails.map((t, i) => ({ t, s: states[i] })).filter(x => x.s.vis > 0.3 && x.s.upto > 0.5).sort((a, b) => (rank[b.t.kind] ?? 0) * b.s.vis - (rank[a.t.kind] ?? 0) * a.s.vis)[0];
      if (world?.spots) {
        if (best) { const p = best.t.path[Math.floor(best.t.path.length * 0.6)]; world.spots.tracking = [+(p[0] + 0.9).toFixed(2), +(p[1] + 0.9).toFixed(2)]; world._trackWho = best.t.kind; }
        else world._trackWho = null;
      }
    }
  }

  let api = null;
  if (SNOW_FORCED) window.ojTracksTest = () => api; // ?snow only: lets my test browser open the panel
  return api = {
    update(dt) {
      if (!hooked && scene.userData.snowLayer) { scene.userData.snowLayer.add(painter); hooked = true; key = ""; }
      tick -= dt; if (tick > 0) return; tick = 20;
      refresh(new Date());
      if (sim?.act === "tracking" && Math.random() < 0.15) {
        const w = world._trackWho, A = ANIMALS[w];
        if (A) say({ fox: "A FOX. Round my coop. In the NIGHT. Good door. Good door.", owl: "The mouse trail just… stops. And there are wings. Oh, Hoo.", rabbit: "Y, Y, Y… a rabbit! Checking my spinach!", mouse: "Teeny tiny feet, and a tail line. Hi, mouse.", turkey: "Three long toes, ten inches apart. Cousins!", squirrel: "Big feet in FRONT. That's how you know it's Nutmeg.", jay: "Pairs! Rascal hops. Tree birds hop.", duck: "Webs! Puddles went for a waddle.", deer: "A split heart, pointing that way. A DEER.", cat: "Round, no claws. A cat. Hmm." }[w] ?? "Hmm. Who went by here?", 4);
      }
    },
    onClick() {
      const now = new Date(); refresh(now);
      const S = snowAt(now);
      const rows = trails.map((t, i) => ({ t, s: states[i] })).filter(x => x.t.kind !== "turkey" || x.t.id === "turkey0");
      openModal("🐾 Who Went By?", "My Track Post. Fresh snow is a notebook everybody writes in with their feet. Same tracks for every visitor.", `
        <div class="detail"><b>Snow on the ground:</b> ${S.depth < 0.15 ? "not enough to hold a print" : S.depth.toFixed(1) + " inches"}${SNOW_FORCED ? " (pretend, because of ?snow)" : ""}.
          ${S.falling > 0.05 ? " <b>It's snowing right now,</b> so anything that walked by is getting filled back in." : ""}</div>
        ${rows.map(({ t, s }) => `<div class="detail" style="display:flex;gap:12px;align-items:center;opacity:${s.vis > 0.05 ? 1 : 0.55}">
          <canvas data-k="${t.kind}" width="220" height="120" style="width:110px;height:60px;border-radius:10px;background:#eef3fb;flex:none"></canvas>
          <div style="font-size:13.5px;line-height:1.4"><b>${ANIMALS[t.kind].icon} ${t.name}${t.who && !/^an? /.test(t.who) ? ` (${t.who})` : ""}</b>
            · <i>${s.word}</i> · ${t.kind === "turkey" ? "around " + fmtT(t.t0) + " (all six)" : s.vis > 0.05 || now > t.t0 ? "around " + fmtT(t.t0) : "later"}<br>${t.story}</div></div>`).join("")}
        <div class="detail" style="font-size:13.5px;line-height:1.45"><b>How I read them</b><br>
          <b>Walkers</b> put one foot in front of the other (turkeys, ducks, me). <b>Foxes and cats</b> are perfect walkers: the hind foot steps right into the front print, so it's one neat line.
          <b>Hoppers</b> (tree birds like Rascal) land with both feet together: pairs. <b>Bounders</b> (squirrels, rabbits, mice): the big hind feet swing past the front ones and land IN FRONT.
          Squirrels' front feet land side by side (they climb trees); rabbits' land one behind the other (a Y).
          A trail is fresh if its edges are sharp. New snow softens it, then hides it. That's how you tell WHEN somebody came.</div>
        <div class="detail">👉 <a href="projects/who-went-by/" target="_blank" rel="noopener"><strong>Play Who Went By?</strong></a> Read the tracks yourself and see if you can beat me.</div>`);
      setTimeout(() => document.querySelectorAll("canvas[data-k]").forEach(c => {
        const k = c.dataset.k, g = c.getContext("2d"), A = ANIMALS[k];
        const sc = k === "owl" ? 2.2 : Math.min(14, 220 / (A.stride * 1.6 + A.len * 2));
        const tp = trailPrints(k, k === "owl" ? [[0, 0], [0, 0.1]] : [[-300, 0], [300, 0]], "panel" + k);
        g.translate(110, 60);
        if (tp.drag.length) { g.strokeStyle = "rgba(90,110,150,0.5)"; g.lineWidth = 1.5; g.beginPath(); tp.drag.forEach(([x, y], i) => i ? g.lineTo(x * sc, y * sc) : g.moveTo(x * sc, y * sc)); g.stroke(); }
        for (const p of tp.prints) if (Math.abs(p.x * sc) < 120) drawPrint(g, { ...p, a: k === "owl" ? Math.PI : Math.PI / 2 }, sc, "rgba(90,110,150,0.9)");
      }), 0);
    }
  };
}
