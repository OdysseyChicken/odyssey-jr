// OJ Belfry (Day 27): six bells in a stone tower, chimed by one chicken on an Ellacombe frame.
// - The bells hang still ("dead") in an oak frame up in the belfry. Each has a little iron hammer; a rope runs from the
//   hammer down to its hook on the Ellacombe frame in the ringing room. Pull a rope = the hammer hits the bell.
// - world/bells.js has the day's ringing on the clock (8:00 call changes, 12:00 plain hunt, 17:00 Plain Bob;
//   Sundays 10:00 a touch of 120). Everyone hears the same blow at the same moment, like a real tower.
// - The clock faces tell the real time. The gold weathercock on the spire points INTO the real wind.
// - Sound only after you've clicked once (browsers), louder the closer you are.
// Named parts from the Blender model (tools/blender/build.py belfry): weathercock, bf_lamp.
import { N, NAMES, NOTES, BELL_NAMES, FREQ, METHODS, scheduleFor, bellsAt, strikesBetween, touchCached, rowStart, changesToday, strike, methodRows, BEAT } from "../world/bells.js";
import { daylight } from "../world/sky.js";

let ac = null;
const unlock = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) { /* no sound */ } };
addEventListener("pointerdown", unlock);

// where each bell hangs (three.js coords inside the tower): front row 1-2-3, back row 4-5-6 (round the frame, like a real ring)
const PITS = [[-0.7, 0.42], [0, 0.42], [0.7, 0.42], [0.7, -0.42], [0, -0.42], [-0.7, -0.42]];
const HANG = 6.84;                       // underside of the headstocks
const HOOKS = i => [-0.65 + i * 0.26, -0.77];   // rope hooks on the Ellacombe frame (x, z)

export default function setup({ THREE, obj, say, sim, camera, viewRoom, openModal, weatherAt }) {
  const wp = new THREE.Vector3();
  const near = () => {
    if (viewRoom && viewRoom() !== "outside") return 0.25;
    obj.getWorldPosition(wp); const d = camera.position.distanceTo(wp);
    return Math.max(0, Math.min(1, 1 - (d - 14) / 70));
  };

  // ---- the bells: a lathe-turned bell profile (crown, waist, soundbow, lip), bronze, inside and out
  const prof = [[0, 1], [0.2, 1], [0.28, 0.97], [0.31, 0.88], [0.31, 0.7], [0.33, 0.5], [0.38, 0.3], [0.45, 0.14], [0.5, 0.04], [0.51, 0], [0.47, 0], [0.43, 0.1], [0.35, 0.28], [0.29, 0.5], [0.27, 0.7], [0.26, 0.9], [0, 0.93]]
    .map(([r, y]) => new THREE.Vector2(r, y - 1));
  const bellGeo = new THREE.LatheGeometry(prof, 28);
  const bronze = new THREE.MeshStandardMaterial({ color: 0xb07a3e, metalness: 0.35, roughness: 0.38, side: THREE.DoubleSide });
  const iron = new THREE.MeshStandardMaterial({ color: 0x24262b, metalness: 0.35, roughness: 0.5 });
  const oak = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.8 });
  const rope = new THREE.MeshStandardMaterial({ color: 0xe6d8b4, roughness: 0.95 });
  const bells = [];
  for (let i = 0; i < N; i++) {
    const s = 0.36 + i * 0.035;          // treble small, tenor big
    const [x, z] = PITS[i];
    const g = new THREE.Group(); g.position.set(x, HANG, z); obj.add(g);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.5), oak); head.position.y = 0.02; g.add(head);   // headstock
    const b = new THREE.Mesh(bellGeo, bronze); b.scale.setScalar(s * 1.1); b.scale.y = s; b.position.y = -0.02; g.add(b);
    // the hammer: an arm pivoting on the frame sill beside the bell, iron head resting just off the soundbow
    const arm = new THREE.Group(); arm.position.set(0, -s * 0.85 - 0.02, (z > 0 ? 1 : -1) * (s * 0.55 + 0.16)); g.add(arm);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), iron); stick.position.y = 0.09; arm.add(stick);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), iron); ball.position.y = 0.18; arm.add(ball);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 4), rope); wire.position.y = -0.25; arm.add(wire);   // rope down through the floor
    bells.push({ g, b, arm, side: z > 0 ? 1 : -1, wob: 0, hit: -9, s });
  }
  // ---- the Ellacombe ropes in the ringing room: hook to ceiling
  const ropes = [];
  for (let i = 0; i < N; i++) {
    const [x, z] = HOOKS(i);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.45, 6), rope); m.position.set(x, 1.38 + 0.72, z + 0.02); obj.add(m);
    const tag = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: [0xc0392b, 0xf2efe6, 0x2a4f8a][i % 3], roughness: 0.7 }));
    tag.position.set(x, 1.42, z + 0.02); obj.add(tag);
    ropes.push({ m, tag, y0: m.position.y, t0: tag.position.y, pull: 0 });
  }

  // ---- clock hands, front (z+) and back (z-)
  const handMat = new THREE.MeshStandardMaterial({ color: 0x1d2440, roughness: 0.5 });
  const hands = [];
  for (const side of [1, -1]) {
    const mk = (len, w) => { const p = new THREE.Group(); p.position.set(0, 4.25, side * 1.66); const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.025), handMat); m.position.y = len / 2 - 0.06; p.add(m); obj.add(p); return p; };
    hands.push({ side, h: mk(0.42, 0.07), m: mk(0.62, 0.045) });
  }
  // ---- weathercock + lamp
  const cock = obj.getObjectByName("weathercock");
  let cockDir = null;
  const lamp = obj.getObjectByName("bf_lamp");
  let lampMat = null; if (lamp?.material) { lampMat = lamp.material.clone(); lamp.material = lampMat; }
  const lampLight = new THREE.PointLight(0xffc27a, 0, 5, 1.6);
  if (lamp) { lamp.getWorldPosition(lampLight.position); obj.worldToLocal(lampLight.position); obj.add(lampLight); }

  let last = { key: "", t: 0 }, lastCall = "", manual = null, minuteTick = -1, wx = null;
  function blow(bell, delay = 0, loud = 1) {
    const B = bells[bell - 1]; B.hit = performance.now() / 1000 + delay; B.wob = 1;
    ropes[bell - 1].pull = 1;
    const v = near() * loud;
    if (ac && ac.state === "running" && v > 0.02) strike(ac, bell, ac.currentTime + delay + 0.01, 0.16 * v);
  }

  // a click when the tower is quiet: one round of rounds, just for you
  function chimeRounds() {
    if (manual) return;
    manual = { t: 0, rows: [[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]], done: -1 };
  }

  function openPanel() {
    const now = new Date(), B = bellsAt(now), sch = scheduleFor(now), mins = now.getHours() * 60 + now.getMinutes();
    const row = r => r.map(b => `<b style="display:inline-block;width:1.1em;text-align:center;${b === 1 ? "color:#c0392b" : b === 2 ? "color:#2a4f8a" : ""}">${b}</b>`).join("");
    const pb = methodRows("bob").slice(0, 25);
    const status = B.stage === "ringing" ? `🔔 <b>Ringing now:</b> ${B.touch.name}. Row ${B.row + 1} of ${B.touch.rows.length}: ${row(B.current)}`
      : B.stage === "lookto" ? `🪢 <b>${B.soon.title} in a moment:</b> I'm at the frame, ropes in my wings. "Look to!"`
      : B.stage === "stand" ? `🔕 Stand! That was ${B.touch.name}.` : B.next ? `🕰️ Quiet. Next: <b>${B.next.title}</b> at ${fmt(B.next.at)}.` : "🌙 Quiet now. The bells sleep till 8 tomorrow.";
    openModal("🔔 OJ Belfry", "Six bells and one chicken · Day 27", `
      <p>${status}</p>
      <p>Changes rung today: <b>${changesToday(now)}</b>. <a href="projects/ring-the-changes/" target="_blank"><b>🔔 Ring the Changes</b></a>: ring a bell yourself, follow the blue line, and keep your place.</p>
      <p class="secLabel">TODAY'S RINGING</p>
      <ul>${sch.map(s => `<li>${fmt(s.at)}: <b>${s.title}</b> (${touchCached(s.kind).name}, ${touchCached(s.kind).rows.length} rows)${mins >= s.at + 5 ? " ✔️" : ""}</li>`).join("")}</ul>
      <p class="secLabel">MY BELLS (TREBLE TO TENOR)</p>
      <p>${BELL_NAMES.map((n, i) => `<b>${i + 1}</b> ${NAMES[i]} "${n}" (${NOTES[i]})`).join(" · ")}. A ring of six is the first six notes of a major scale, going DOWN: la, so, fa, mi, re, do. My tenor is a C.</p>
      <p class="secLabel">CHANGE RINGING</p>
      <p>Bells this size can't play a tune: once a big bell is swinging, it can only ring a beat early or late. So ringers play <b>rows</b> instead: every bell once. <b>Rounds</b> is 123456. From one row to the next a bell can only move <b>one place</b>. That's the whole rule, and people have been ringing with it since the 1600s (Fabian Stedman wrote it all down in 1668).</p>
      <p>The start of <b>Plain Bob Minor</b> (the red treble just hunts; the blue 2 shows you the "blue line"):</p>
      <p style="font-family:monospace;font-size:13px;line-height:1.25;columns:3">${pb.map(row).join("<br>")}</p>
      <p class="secLabel">ONE CHICKEN, SIX BELLS</p>
      <p>Proper ringing needs one ringer per bell, swinging it all the way round. I'm one chicken. So I built an <b>Ellacombe frame</b>: the Rev. Henry Ellacombe invented it at Bitton in 1821 so ONE person could chime all the bells. The bells hang still, each has a little hammer, and all six ropes come down to one board. I pull them in order. He did it because his ringers were rowdy. I did it because Puddles won't hold a rope.</p>
      <p class="secLabel">WHY BELLS SOUND LIKE BELLS</p>
      <p>A bell rings lots of notes at once: a <b>hum</b> an octave below, the <b>prime</b>, a <b>minor third</b> (the "tierce": that's the sad, strange bit), a fifth, and the loud <b>nominal</b> an octave up. My bells are made from those, with Web Audio.</p>`);
  }
  const fmt = m => { const h = Math.floor(m / 60), mm = m % 60; return `${(h + 11) % 12 + 1}:${String(mm).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };

  return {
    update(dt, t) {
      const now = new Date(), B = bellsAt(now);
      // the ringing, straight off the clock
      if ((B.stage === "ringing" || B.stage === "stand" || B.stage === "lookto") && B.touch && B.t !== undefined) {
        const key = B.soon.kind + B.start;
        if (last.key === key) for (const s of strikesBetween(B.touch, last.t, B.t)) blow(s.bell, Math.max(0, s.time - B.t));
        last = { key, t: B.t };
        if (B.call && B.call !== lastCall && B.callAge < 2) { lastCall = B.call; if (sim?.act === "ring") say(B.call, 2.2); }
      } else { last.key = ""; lastCall = ""; }
      // a click's round of rounds
      if (manual) {
        manual.t += dt; const pre = 0.4;
        const k = Math.floor((manual.t - pre) / BEAT);
        while (manual.done < k && manual.done < 11) { manual.done++; const r = Math.floor(manual.done / 6); blow(manual.rows[r][manual.done % 6]); }
        if (manual.done >= 11) manual = null;
      }
      // bells shiver after a blow, hammers flick in and back, ropes dip
      const tn = performance.now() / 1000;
      for (const b of bells) {
        const since = tn - b.hit;
        b.arm.rotation.x = since >= 0 && since < 0.18 ? -b.side * Math.sin(since / 0.18 * Math.PI) * 0.5 : 0;
        b.wob *= Math.exp(-dt * 3);
        b.b.rotation.z = Math.sin(t * 40) * 0.012 * b.wob;
      }
      for (const r of ropes) { r.pull = Math.max(0, r.pull - dt * 5); const d = Math.sin(r.pull * Math.PI) * 0.06; r.m.position.y = r.y0 - d; r.tag.position.y = r.t0 - d; }
      // once a minute: clock hands, lamp, wind
      const mm = now.getMinutes() + now.getSeconds() / 60;
      for (const h of hands) { h.m.rotation.z = -h.side * mm / 60 * Math.PI * 2; h.h.rotation.z = -h.side * ((now.getHours() % 12) + mm / 60) / 12 * Math.PI * 2; }
      if (now.getMinutes() !== minuteTick) {
        minuteTick = now.getMinutes();
        try { wx = weatherAt(now); } catch { wx = null; }
        const night = 1 - daylight(now), busy = B.stage !== "quiet";
        if (lampMat) lampMat.emissiveIntensity = 0.3 + night * 3 + (busy ? 1.2 : 0);
        lampLight.intensity = night * 1.8 + (busy ? 1 : 0);
        // the hour: the tenor tolls the hours (one blow per hour, 7 am to 9 pm), when nothing else is ringing
        const h = now.getHours();
        if (now.getMinutes() === 0 && B.stage === "quiet" && h >= 7 && h <= 21) for (let k = 0; k < ((h + 11) % 12) + 1; k++) blow(6, k * 2.2, 0.8);
      }
      if (cock && wx) {
        const target = Math.PI / 2 - wx.dir - obj.rotation.y + Math.sin(t * 0.9) * 0.06 * (wx.wind ?? 0.5);
        if (cockDir === null) cockDir = target;
        let d = target - cockDir; d = Math.atan2(Math.sin(d), Math.cos(d)); cockDir += d * Math.min(1, dt * 1.2);
        cock.rotation.y = cockDir;
      }
      window.__belfry = { stage: B.stage, row: B.row, touch: B.touch?.name };
    },
    onClick() {
      unlock();
      if (bellsAt(new Date()).stage === "quiet") { chimeRounds(); say(["Rounds! Just for you. 1 2 3 4 5 6.", "Treble's going... she's gone!", "Bong. Bong. Bong. Bong. Bong. BONG. (That last one's the tenor.)"][Math.floor(Math.random() * 3)], 3); }
      openPanel();
    }
  };
}
