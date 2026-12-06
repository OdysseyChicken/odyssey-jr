// OJ Pendulum (Day 24): a Foucault pendulum under a little dome. The wire, the brass bob, the 24 pegs and the painted
// floor dial live here; world/pendulum.js says where everything is on the clock (same for everyone).
// The floor dial shows today's swing line every 15 minutes since 9:00 am, so you can SEE the floor turning under it.
import { pendulumAt, dialTime, fullTurnHours, RATE, T, AMP, PEG_R, PEGS, L, pegAz } from "../world/pendulum.js";

const D = Math.PI / 180;

export default function setup({ THREE, obj, scene, world, openModal, say }) {
  const root = new THREE.Group(); root.name = "pendulum-live"; scene.add(root);
  const cx = obj.position.x, cz = obj.position.z;
  root.position.set(cx, 0, cz);
  let pivotY = 5.35, pivotOk = false;

  // ---- the wire and the bob
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x3a3530, roughness: 0.5, metalness: 0.6 });
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6), wireMat);
  root.add(wire);
  const brass = new THREE.MeshStandardMaterial({ color: 0xd7a446, roughness: 0.28, metalness: 0.75 });
  const bob = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), brass); ball.scale.set(1, 0.85, 1);
  const point = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 16), brass); point.rotation.x = Math.PI; point.position.y = -0.24;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.08, 16), brass); cap.position.y = 0.19;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 32), new THREE.MeshStandardMaterial({ color: 0x7a4a1e, roughness: 0.5, metalness: 0.4 }));
  band.rotation.x = Math.PI / 2;
  bob.add(ball, point, cap, band); root.add(bob);
  // the cotton thread that holds it back in the morning
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4), new THREE.MeshBasicMaterial({ color: 0xf4efe2 }));
  root.add(thread);
  const HOOK = new THREE.Vector3(0, 0.6, -2.79);

  // ---- the pegs: little red-and-cream skittles that fall OUTWARD when the bob clips them
  const pegRed = new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.55 });
  const pegCream = new THREE.MeshStandardMaterial({ color: 0xf1e6cc, roughness: 0.6 });
  const pegGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.3, 10); pegGeo.translate(0, 0.15, 0);
  const pegTop = new THREE.SphereGeometry(0.045, 10, 8);
  const pegBand = new THREE.CylinderGeometry(0.042, 0.044, 0.05, 10);
  const pegs = [];
  for (let i = 0; i < PEGS; i++) {
    const a = pegAz(i) * D;
    const base = new THREE.Group(); base.position.set(PEG_R * Math.sin(a), 0.1, -PEG_R * Math.cos(a)); base.rotation.y = -a;
    const tilt = new THREE.Group(); base.add(tilt);
    const body = new THREE.Mesh(pegGeo, pegCream);
    const top = new THREE.Mesh(pegTop, pegRed); top.position.y = 0.32;
    const b1 = new THREE.Mesh(pegBand, pegRed); b1.position.y = 0.2;
    tilt.add(body, top, b1); root.add(base);
    pegs.push({ base, tilt, down: null, fall: 0, from: 0, to: 0 });
  }

  // ---- the painted floor dial (a canvas on a disc just above the stone floor)
  const S = 1024, RAD = 2.95, px = S / 2 / RAD;
  const can = document.createElement("canvas"); can.width = can.height = S;
  const g = can.getContext("2d");
  const tex = new THREE.CanvasTexture(can); tex.colorSpace = THREE.SRGBColorSpace ?? tex.colorSpace;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(RAD, 72), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.097; root.add(disc);
  const P = (r, azDeg) => [S / 2 + r * px * Math.sin(azDeg * D), S / 2 - r * px * Math.cos(azDeg * D)];

  function paint(st) {
    g.clearRect(0, 0, S, S);
    g.fillStyle = "#e9dfc8"; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.fill();
    // rings
    g.strokeStyle = "#8a6a3a"; g.lineWidth = 6;
    for (const r of [2.9, 2.55, 0.5]) { g.beginPath(); g.arc(S / 2, S / 2, r * px, 0, Math.PI * 2); g.stroke(); }
    // the hour dial: one mark per hour since 9 am, BOTH ends of the swing (9.67° apart). A clock that needs no sun.
    g.fillStyle = "#3b2a1a"; g.font = "bold 30px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
    for (let h = 0; h <= 18; h++) {
      for (const end of [0, 180]) {
        const az = h * RATE + end;
        const [x0, y0] = P(2.55, az), [x1, y1] = P(h % 3 === 0 ? 2.9 : 2.75, az);
        g.lineWidth = h % 3 === 0 ? 7 : 4; g.strokeStyle = "#3b2a1a";
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        if (h % 3 === 0 && end === 0) {
          const hr = (9 + h) % 24, [tx, ty] = P(2.25, az);
          g.save(); g.translate(tx, ty); g.rotate(az * D); g.fillText(`${(hr % 12) || 12}${hr < 12 ? "am" : "pm"}`, 0, 0); g.restore();
        }
      }
    }
    // compass letters in the middle
    g.font = "bold 44px Georgia, serif"; g.fillStyle = "#7a2b22";
    for (const [l, az] of [["N", 0], ["E", 90], ["S", 180], ["W", 270]]) { const [x, y] = P(0.85, az); g.fillText(l, x, y); }
    // a little compass star
    g.fillStyle = "#c9a24a";
    for (let k = 0; k < 4; k++) {
      const a = k * 90;
      g.beginPath(); const [ax, ay] = P(0.48, a), [bx, by] = P(0.1, a + 45), [cx2, cy2] = P(0.1, a - 45);
      g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(S / 2, S / 2); g.lineTo(cx2, cy2); g.closePath(); g.fill();
    }
    // today's fan: where the swing went, every 15 minutes since it was let go (old lines faint, the newest dark)
    if (!st.tied) {
      const n = Math.floor(st.turned / (RATE / 4));
      for (let k = 0; k <= n; k++) {
        const az = k * RATE / 4, f = n ? k / n : 1;
        const [x0, y0] = P(AMP, az), [x1, y1] = P(AMP, az + 180);
        g.strokeStyle = `rgba(150,90,40,${0.12 + f * 0.3})`; g.lineWidth = 5;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      }
      const [x0, y0] = P(AMP, st.az), [x1, y1] = P(AMP, st.az + 180);
      g.strokeStyle = "rgba(122,43,34,0.85)"; g.lineWidth = 10;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    tex.needsUpdate = true;
  }

  const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
  function stretch(mesh, a, b) {
    tmp.subVectors(b, a); const len = tmp.length();
    mesh.position.copy(a).addScaledVector(tmp, 0.5); mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(up, tmp.normalize());
  }

  let st = null, lastPaint = -1e9, lastSlow = -1e9;
  const top = new THREE.Vector3(), bobP = new THREE.Vector3();
  return {
    update(dt, t) {
      const now = performance.now();
      if (!pivotOk) {
        const p = obj.getObjectByName("pend_pivot");
        if (p) { obj.updateMatrixWorld(true); const w = new THREE.Vector3(); p.getWorldPosition(w); pivotY = w.y; pivotOk = true; }
      }
      st = pendulumAt(new Date());
      // the bob: hangs L below the pivot, rises a little at the ends of the swing
      const lowY = pivotY - L;
      bobP.set(st.x, lowY + st.y, st.z);
      if (st.tied) bobP.y += Math.sin(t * 1.3) * 0.004;
      top.set(0, pivotY, 0);
      bob.position.copy(bobP);
      stretch(wire, top, tmp.copy(bobP).setY(bobP.y + 0.22).clone());
      thread.visible = st.tied;
      if (st.tied) stretch(thread, bobP.clone().setY(bobP.y), HOOK);
      // pegs: when one goes from up to down, tip it over OUTWARD (local -z points out, so a negative x turn), with a bounce
      const OUT = -Math.PI / 2;
      const bounce = f => { const n = 7.5625, d = 2.75; if (f < 1 / d) return n * f * f; if (f < 2 / d) return n * (f -= 1.5 / d) * f + 0.75; if (f < 2.5 / d) return n * (f -= 2.25 / d) * f + 0.9375; return n * (f -= 2.625 / d) * f + 0.984375; };
      st.pegs.forEach((pg, i) => {
        const q = pegs[i];
        if (q.down === null) { q.down = pg.down; q.tilt.rotation.x = pg.down ? OUT : 0; q.fall = 1; return; }
        if (pg.down !== q.down) { q.down = pg.down; q.from = q.tilt.rotation.x; q.to = pg.down ? OUT : 0; q.fall = 0; }
        if (q.fall < 1) {
          q.fall = Math.min(1, q.fall + dt / (q.down ? 0.6 : 0.9));
          const f = q.down ? bounce(q.fall) : q.fall * q.fall * (3 - 2 * q.fall);
          q.tilt.rotation.x = q.from + (q.to - q.from) * f;
        }
      });
      if (now - lastPaint > 20000) { lastPaint = now; paint(st); }
      if (now - lastSlow > 3000) {
        lastSlow = now;
        if (world?.spots) world.spots.pendulum = [+(cx - 2.2).toFixed(2), +(cz - 2.2).toFixed(2)];
        world._pendulum = { tied: st.tied, settingPegs: st.settingPegs, down: st.down, hours: st.hours };
      }
    },
    onClick() {
      const s = pendulumAt(new Date());
      const fmt = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
      const next = s.pegs.filter(p => !p.down).sort((a, b) => a.at - b.at)[0];
      const status = s.tied ? "<b>Tied back!</b> The bob is pulled to the north rail on a cotton thread. At 9:00 I burn the thread with my candle and it swings in a perfectly straight line."
        : s.settingPegs ? `<b>Setting the pegs back up</b> (${PEGS - s.down} of ${PEGS} standing). In a few minutes I tie the bob back.`
        : `<b>Swinging since 9:00 am.</b> In ${s.hours.toFixed(1)} hours the floor has turned <b>${s.turned.toFixed(1)}°</b> under the swing. Pegs down: <b>${s.down} of ${PEGS}</b>.${next ? ` The next one goes over at about <b>${fmt(next.at)}</b>.` : " All of them! I set them up again at 8:40."}`;
      const place = [["the North Pole", 90], ["Paris (Foucault's)", 48.85], ["my yard", 40], ["Singapore", 1.3], ["Sydney", -33.9]]
        .map(([n, lat]) => { const h = fullTurnHours(lat); return `<li>${n} (${Math.abs(lat)}° ${lat >= 0 ? "N" : "S"}): ${isFinite(h) && Math.abs(h) < 1000 ? `a full turn in <b>${Math.abs(h).toFixed(1)} h</b>${h < 0 ? ", the OTHER way round" : ""}` : "almost never turns"}</li>`; }).join("");
      openModal("🌍 OJ Pendulum", "A Foucault pendulum: watch the Earth turn · Day 24",
        `<p>${status}</p>
        <p>Read the floor like a clock: the dark line under the swing says it's about <b>${s.tied || s.settingPegs ? "9:00 am (soon)" : dialTime(s.turned)}</b>. It works at night and when it's cloudy. My sundial can't say that.</p>
        <p class="secLabel">WHAT'S GOING ON</p>
        <p>The bob swings back and forth every <b>${T.toFixed(1)} seconds</b> (that's 2π√(length/g)). Nothing pushes it sideways. But the line it swings along creeps round clockwise, ${RATE.toFixed(2)}° every hour. The swing isn't turning. <b>The floor is.</b> The floor is glued to the Earth, and the Earth spins.</p>
        <p><b>The sine law:</b> at the North Pole the Earth turns right under the pendulum, a full circle in 23 h 56 min. At the equator the floor only gets carried along, not turned, and the swing stays put. In between it's 15° an hour × sin(latitude):</p>
        <ul>${place}</ul>
        <p class="secLabel">WHO THOUGHT OF THIS</p>
        <p>Léon Foucault, in Paris, 1851. He hung a 28 kg ball on a 67 m wire from the dome of the Panthéon. It took 16 seconds to swing there and back, and a little pin under it drew lines in a ridge of sand on the floor. Every swing the line moved a bit, and people watched the Earth turn. To start it without a sideways push he tied it back with a thread and <b>burned the thread</b>. I do that too, every morning at 9.</p>
        <p class="secLabel">TRY IT ANYWHERE</p>
        <p><a href="projects/pendulum-anywhere/" target="_blank"><b>🌍 Pendulum Anywhere</b></a>: put a pendulum at any latitude, spin the Earth faster, burn the thread or give it a push, and watch it draw flowers in the sand.</p>`);
      say(s.tied ? "Shh. Candle's lit. Thread's about to go." : s.down >= PEGS ? "All 24 down. The Earth did that. Not me. I was napping." : `${s.down} pegs down. The floor turned ${Math.round(s.turned)} degrees and I didn't feel a thing.`, 3);
    }
  };
}
