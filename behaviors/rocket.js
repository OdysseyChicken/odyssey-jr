// OJ Rocket Field (Day 25): Featherweight, my model rocket. world/rocket.js says where it is on the clock (the same for
// everyone): on the prep table, on the rod, climbing on its flame, coasting on its smoke trail, under its parachute (or
// a yellow streamer when it's windy), lying in the grass, stuck in a pine, or tucked under my wing on the way back.
// This file draws it all: the rocket, the flame, the smoke, the chute, the lamp and key on the controller, the flag,
// and the countdown. Click the field to watch from the range camera.
import { rocketAt, launchesFor, MOTORS, FEATHERWEIGHT, K, PAD, mph } from "../world/rocket.js";

let ac = null;
const unlock = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) { /* no sound */ } };
addEventListener("pointerdown", unlock);
// a whoosh: filtered noise that rises and fades (only if the visitor has clicked something, browsers' rule)
function whoosh(secs) {
  if (!ac || ac.state !== "running") return;
  const n = ac.sampleRate * secs, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / (ac.sampleRate * 0.05)) * Math.pow(1 - i / n, 1.5);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.8;
  f.frequency.setValueAtTime(500, ac.currentTime); f.frequency.exponentialRampToValueAtTime(2400, ac.currentTime + secs);
  const g = ac.createGain(); g.gain.value = 0.25;
  src.connect(f).connect(g).connect(ac.destination); src.start();
}
function pop() {
  if (!ac || ac.state !== "running") return;
  const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(180, ac.currentTime); o.frequency.exponentialRampToValueAtTime(60, ac.currentTime + 0.15);
  g.gain.setValueAtTime(0.18, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.2); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.25);
}

export default function setup({ THREE, obj, scene, say, chicken, world, openModal, camera, controls, setFollow, chickenInfo }) {
  const D = Math.PI / 180;
  // ---------- Featherweight (built here so it can fly) ----------
  const rocket = new THREE.Group(); rocket.name = "featherweight"; scene.add(rocket);
  const R = 0.085, BODY = 1.42, NOSE = 0.42;
  // body tube with a black-and-white roll pattern (so you can see if it spins) and my name down the side
  const can = document.createElement("canvas"); can.width = 256; can.height = 1024;
  const g = can.getContext("2d");
  g.fillStyle = "#f3ead6"; g.fillRect(0, 0, 256, 1024);
  g.fillStyle = "#b8322a"; g.fillRect(0, 60, 256, 40); g.fillRect(0, 900, 256, 26);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#f3ead6" : "#1d2340"; g.fillRect(i * 64, 760, 64, 70); g.fillStyle = i % 2 ? "#1d2340" : "#f3ead6"; g.fillRect(i * 64, 830, 64, 70); }
  g.save(); g.translate(128 + 64, 430); g.rotate(-Math.PI / 2); g.fillStyle = "#1d2340"; g.font = "bold 54px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("FEATHERWEIGHT", 0, 0); g.restore();
  g.fillStyle = "#c9a24a"; g.font = "bold 46px Georgia, serif"; g.textAlign = "center"; g.fillText("OJ", 64, 190);
  const tubeTex = new THREE.CanvasTexture(can); tubeTex.colorSpace = THREE.SRGBColorSpace ?? tubeTex.colorSpace;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, BODY, 24, 1, true), new THREE.MeshStandardMaterial({ map: tubeTex, roughness: 0.6, side: THREE.DoubleSide }));
  body.position.y = BODY / 2; rocket.add(body);
  const red = new THREE.MeshStandardMaterial({ color: 0xc23a2c, roughness: 0.45 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x1d2340, roughness: 0.55 });
  const pts = []; for (let i = 0; i <= 16; i++) { const f = i / 16; pts.push(new THREE.Vector2(R * Math.sqrt(Math.max(0, 1 - f * f)) * (1 - 0.15 * f), f * NOSE)); } // an ogive-ish curve
  const nose = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), red); nose.position.y = BODY; rocket.add(nose);
  // three fins (swept trapezoids)
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(0.3, -0.08); fs.lineTo(0.3, 0.12); fs.lineTo(0, 0.36); fs.lineTo(0, 0);
  const finGeo = new THREE.ExtrudeGeometry(fs, { depth: 0.014, bevelEnabled: false }); finGeo.translate(0, 0, -0.007);
  for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(finGeo, navy); const a = k * 2 * Math.PI / 3; f.position.set(Math.cos(a) * R, 0.04, Math.sin(a) * R); f.rotation.y = -a; rocket.add(f); }
  // launch lug, motor nozzle
  const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xd8c39a, roughness: 0.7 }));
  lug.position.set(0, 0.6, R + 0.02); rocket.add(lug);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.8 }));
  nozzle.position.y = 0.0; rocket.add(nozzle);
  // the flame: two glowing cones
  const flame = new THREE.Group(); rocket.add(flame);
  const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 12), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9, depthWrite: false }));
  f1.rotation.x = Math.PI; f1.position.y = -0.3;
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.35, 10), new THREE.MeshBasicMaterial({ color: 0xfff3c0, depthWrite: false }));
  f2.rotation.x = Math.PI; f2.position.y = -0.17;
  flame.add(f1, f2); flame.visible = false;
  const glow = new THREE.PointLight(0xffa040, 0, 8); glow.position.y = -0.3; rocket.add(glow);

  // ---------- parachute (12-inch, orange and cream gores) and streamer ----------
  const cc = document.createElement("canvas"); cc.width = 256; cc.height = 32; const cg = cc.getContext("2d");
  for (let i = 0; i < 8; i++) { cg.fillStyle = i % 2 ? "#f6ead2" : "#f08a24"; cg.fillRect(i * 32, 0, 32, 32); }
  const chuteTex = new THREE.CanvasTexture(cc); chuteTex.colorSpace = THREE.SRGBColorSpace ?? chuteTex.colorSpace;
  const chute = new THREE.Group(); scene.add(chute);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshStandardMaterial({ map: chuteTex, roughness: 0.8, side: THREE.DoubleSide }));
  chute.add(canopy);
  const lineGeo = new THREE.BufferGeometry(), lp = [];
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = 0.75 * Math.sin(Math.PI * 0.42), y = 0.75 * Math.cos(Math.PI * 0.42); lp.push(Math.cos(a) * r, y, Math.sin(a) * r, 0, -1.3, 0); }
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x5a4a3a })); chute.add(lines);
  chute.visible = false;
  const streamer = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.4, 1, 24), new THREE.MeshStandardMaterial({ color: 0xf7cf3a, roughness: 0.7, side: THREE.DoubleSide }));
  streamer.geometry.translate(0, -1.2, 0); scene.add(streamer); streamer.visible = false;
  const sBase = streamer.geometry.attributes.position.array.slice();

  // ---------- smoke puffs ----------
  const sc = document.createElement("canvas"); sc.width = sc.height = 64; const sg = sc.getContext("2d");
  const grd = sg.createRadialGradient(32, 32, 2, 32, 32, 30); grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.5, "rgba(240,240,235,0.6)"); grd.addColorStop(1, "rgba(230,230,225,0)");
  sg.fillStyle = grd; sg.fillRect(0, 0, 64, 64);
  const smokeTex = new THREE.CanvasTexture(sc);
  const puffs = [];
  for (let i = 0; i < 260; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0xdedbd2, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false; scene.add(s); puffs.push({ s, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1 });
  }
  let pi = 0;
  function puff(x, y, z, size, life, vx = 0, vy = 0, vz = 0, tint = 0xdedbd2) {
    const p = puffs[pi++ % puffs.length];
    p.s.position.set(x, y, z); p.s.visible = true; p.life = 0; p.max = life; p.size = size; p.vx = vx; p.vy = vy; p.vz = vz; p.s.material.color.setHex(tint);
  }

  // ---------- parts on the model ----------
  const seat = new THREE.Vector3(PAD[0], 0.62, PAD[1]), tableP = new THREE.Vector3(PAD[0] + 3.5, 0.88, PAD[1] + 3.1);
  let partsOk = false, lampMat = null, key = null, flag = null, flagY = 0;
  function findParts() {
    obj.updateMatrixWorld(true);
    const s = obj.getObjectByName("rk_seat"), tb = obj.getObjectByName("rk_table");
    if (!s || !tb) return;
    s.getWorldPosition(seat); tb.getWorldPosition(tableP);
    const lamp = obj.getObjectByName("rk_lamp"); if (lamp?.material) { lampMat = lamp.material.clone(); lamp.material = lampMat; }
    key = obj.getObjectByName("rk_key"); flag = obj.getObjectByName("rk_flag"); if (flag) flagY = flag.position.y;
    partsOk = true;
  }

  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), axis = new THREE.Vector3();
  let lastStage = "", lastCount = null, watching = false, watchUntil = 0, smokeT = 0, wind = { x: 0, z: 0 };
  let savedPolar = null;
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
  controls.addEventListener?.("start", () => { if (watching) { watching = false; if (savedPolar != null) controls.maxPolarAngle = savedPolar; savedPolar = null; } }); // the visitor grabbed the camera

  // the range camera: a fixed tripod south-west of the pad that tilts up to follow the rocket (like real tracking cameras).
  // OrbitControls won't look up past the horizon, so I loosen that while watching and put it back after.
  function startWatching() {
    watching = true; watchUntil = 0;
    setFollow?.(false);
    if (savedPolar == null) savedPolar = controls.maxPolarAngle;
    controls.maxPolarAngle = Math.PI * 0.97;
    camPos.set(PAD[0] + 6, 2.4, PAD[1] + 14); camera.position.copy(camPos);
    controls.target.set(seat.x, seat.y + 2, seat.z); controls.update();
  }
  function stopWatching() { watching = false; if (savedPolar != null) controls.maxPolarAngle = savedPolar; savedPolar = null; setFollow?.(true); }

  return {
    update(dt, t) {
      if (!partsOk) findParts();
      const st = rocketAt(new Date());
      const P = st.pose;
      const L = st.launch;
      if (L) { const d = -L.dirFrom; wind = { x: -Math.sin(L.dirFrom) * L.knots * 0.04, z: Math.cos(L.dirFrom) * L.knots * 0.04 }; void d; }
      // ---- the rocket's pose
      flame.visible = P.flame > 0; glow.intensity = P.flame ? 2.5 + Math.random() * 1.5 : 0;
      if (P.flame) { const k = 0.8 + Math.random() * 0.5; f1.scale.set(1, k, 1); f2.scale.set(1, 0.8 + Math.random() * 0.4, 1); }
      chute.visible = false; streamer.visible = false;
      rocket.visible = true;
      if (P.where === "table") {
        rocket.position.copy(tableP); rocket.position.x -= 0.75; rocket.rotation.set(0, 0, -Math.PI / 2); rocket.position.y += R;
      } else if (P.where === "pad") {
        rocket.position.copy(seat); rocket.rotation.set(0, 0, 0);
        // a little shimmer in the last seconds (the igniter glowing)
        if (st.count != null && st.count <= 1) rocket.position.y += Math.sin(t * 80) * 0.003;
      } else if (P.where === "air") {
        rocket.position.set(P.x, seat.y + P.y, P.z);
        if (P.chute > 0) {
          // hanging under the chute (or streamer), tipped over and swinging
          const sw = Math.sin(t * 1.6) * 0.25;
          rocket.quaternion.setFromAxisAngle(axis.set(Math.cos(P.dir), 0, -Math.sin(P.dir)).normalize(), 1.2 + sw);
          const rec = L?.recovery ?? "chute";
          if (rec === "chute") {
            chute.visible = true; const o = Math.max(0.15, P.chute);
            chute.scale.set(o, 0.5 + o * 0.5, o);
            chute.position.set(P.x + Math.sin(t * 1.6) * 0.3, seat.y + P.y + 1.9, P.z);
            chute.rotation.set(0, t * 0.3, Math.sin(t * 1.6) * 0.12);
          } else {
            streamer.visible = true; streamer.position.set(P.x, seat.y + P.y + 2.6, P.z); streamer.rotation.y = P.dir;
            const a = streamer.geometry.attributes.position;
            for (let i = 0; i < a.count; i++) { const yy = sBase[i * 3 + 1]; a.array[i * 3 + 2] = Math.sin(yy * 4 + t * 14) * 0.12 * (-yy / 2.4); }
            a.needsUpdate = true; rocket.position.y += 0.6;
          }
        } else {
          // pointing along its path (tipped by P.ang toward the downwind side; negative = into the wind)
          axis.set(Math.cos(P.dir), 0, -Math.sin(P.dir)).normalize();
          rocket.quaternion.setFromAxisAngle(axis, P.ang);
        }
      } else if (P.where === "ground") {
        rocket.position.set(P.x, R, P.z); rocket.rotation.set(0, 0.7, -Math.PI / 2);
        if (L?.recovery === "chute") { chute.visible = true; chute.position.set(P.x + 1.1, 0.04, P.z + 0.4); chute.scale.set(1, 0.08, 0.8); chute.rotation.set(0, 0.4, 0); }
        else { streamer.visible = true; streamer.position.set(P.x + 0.3, 0.03, P.z); streamer.rotation.set(-Math.PI / 2, 0, 0.9); }
      } else if (P.where === "tree") {
        rocket.position.set(P.x + 0.6, P.y, P.z + 0.5); rocket.rotation.set(0.3, 0, 1.2);
        if (L?.recovery === "chute") { chute.visible = true; chute.position.set(P.x + 0.4, P.y + 0.8, P.z + 0.3); chute.scale.set(0.9, 0.5, 0.9); chute.rotation.set(0.6, 0, 0.3); }
      } else if (P.where === "carried") {
        // tucked under my wing on the walk back
        rocket.position.copy(chicken.position).add(new THREE.Vector3(0, 0.95, 0)); rocket.rotation.set(0, chicken.rotation.y, Math.PI / 2 - 0.15);
        rocket.position.x += Math.cos(chicken.rotation.y) * 0.35; rocket.position.z -= Math.sin(chicken.rotation.y) * 0.35;
      }
      // ---- the controller and the flag
      if (lampMat) { lampMat.emissiveIntensity = st.lamp ? 2.5 + Math.sin(t * 6) * 0.3 : 0.05; }
      if (key) key.visible = !!st.key;
      const hot = ["armed", "count", "misfire", "boost", "coast", "chute"].includes(st.stage);
      if (flag) { flag.position.y += ((hot ? flagY : flagY - 1.7) - flag.position.y) * Math.min(1, dt * 2); flag.rotation.z = Math.sin(t * 3) * 0.06; }
      // ---- smoke
      smokeT -= dt;
      if (P.where === "air" && P.smoke && smokeT <= 0) {
        smokeT = P.smoke === 2 ? 0.02 : 0.06;
        puff(rocket.position.x, rocket.position.y - 0.1, rocket.position.z, P.smoke === 2 ? 1.4 : 1.1, P.smoke === 2 ? 18 : 26, (Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1);
      }
      if (st.stage === "boost" && st.secs < 0.6) for (let k = 0; k < 3; k++) puff(seat.x + (Math.random() - 0.5) * 0.4, seat.y - 0.1, seat.z + (Math.random() - 0.5) * 0.4, 1.0, 8, (Math.random() - 0.5) * 1.6, 0.3, (Math.random() - 0.5) * 1.6);
      for (const p of puffs) {
        if (!p.s.visible) continue;
        p.life += dt; const f = p.life / p.max;
        if (f >= 1) { p.s.visible = false; continue; }
        p.s.position.x += (p.vx + wind.x) * dt; p.s.position.y += p.vy * dt; p.s.position.z += (p.vz + wind.z) * dt;
        p.vx *= 0.98; p.vz *= 0.98;
        const sz = p.size * (1 + f * 3); p.s.scale.set(sz, sz, sz);
        p.s.material.opacity = Math.min(1, p.life * 6) * (1 - f) * 0.75;
      }
      // ---- moments (stage changes)
      if (st.stage !== lastStage) {
        const was = lastStage; lastStage = st.stage;
        if (was) {
          if (st.stage === "boost") whoosh(MOTORS[L.motor].burn + 0.6);
          if (st.stage === "chute") { pop(); for (let k = 0; k < 12; k++) puff(rocket.position.x, rocket.position.y + 0.8, rocket.position.z, 0.6, 6, (Math.random() - 0.5) * 2, (Math.random() - 0.3) * 1.5, (Math.random() - 0.5) * 2, 0xe9e0d0); }
          if (st.stage === "misfire") say("Click. ...nothing. Key OUT. Now we wait sixty seconds. Safety code.", 5);
          if (st.stage === "landed" && was === "chute") say(L.tree ? "Oh no." : "Touchdown! Going to get it!", 3);
          if (st.stage === "tree") say("It's in the pine. Rule 11: I do NOT climb tall trees. I'll wait for a gust.", 6);
        }
        if (watching && st.stage === "home") stopWatching();
      }
      if (st.count !== lastCount) {
        lastCount = st.count;
        if (st.count != null && st.count <= 5 && chickenInfo?.().act === "rocketry") say(st.count === 1 ? "1... LAUNCH!" : `${st.count}...`, 1.1);
      }
      // ---- the range camera: follows the rocket up and back down
      if (watching) {
        const target = P.where === "air" ? rocket.position : P.where === "pad" ? seat : rocket.position;
        camTgt.copy(target); if (P.where === "pad") camTgt.y += 1.5;
        controls.target.lerp(camTgt, Math.min(1, dt * 3));
        camera.position.copy(camPos);
        controls.update();
        if (["landed", "fetch", "tree"].includes(st.stage)) { watchUntil ||= performance.now() + 8000; if (performance.now() > watchUntil) stopWatching(); }
      }
      // ---- tell the life sim where things are (index.html sends me out to fetch it)
      world._rocket = { stage: st.stage };
    },
    onClick() {
      const now = new Date();
      const st = rocketAt(now), plan = launchesFor(now);
      const fmt = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
      const rows = plan.map(l => {
        const f = l.flight;
        const done = l.go && now > new Date(l.t0.getTime() + f.tLand * 1000);
        const status = !l.go ? `<span style="color:#9a3b2c">SCRUBBED</span>: ${l.why}`
          : `${l.motor} motor, ${l.recovery === "streamer" ? "yellow streamer" : "parachute"} (wind ${Math.round(mph(l.knots))} mph)${l.misfire && now > l.planned ? " (misfire first! new igniter, 4 minutes late)" : ""}: ${done || now > l.t0 ? `went up <b>${Math.round(f.apogee)} m</b> (${Math.round(f.apogee * 3.281)} ft), top speed ${Math.round(f.maxV * 2.237)} mph, ${f.recovery === "chute" ? "parachute" : "streamer"} out ${f.ejectBefore < 0 ? (f.tApogee - f.tEject).toFixed(1) + " s before" : (f.tEject - f.tApogee).toFixed(1) + " s after"} the very top, down after ${Math.round(f.tLand)} s, ${Math.round(Math.abs(f.land))} m downwind${l.tree ? " <b>... in a pine tree</b>" : ""}` : "<i>not yet</i>"}`;
        return `<li><b>${l.label}</b>: ${status}</li>`;
      }).join("");
      const live = { prep: "I'm at the prep table packing it: flameproof wadding first (so the ejection charge doesn't melt the chute), then the parachute, rolled tight, then the nose cone. Motor in, igniter in.",
        pad: "I'm sliding it onto the launch rod and clipping the igniter wires on.", armed: "The key is in. The green lamp says the igniter is connected. Range is hot (flag up). Everybody back!",
        count: "COUNTDOWN!", misfire: "MISFIRE. Key out, wait 60 seconds, then I walk up and change the igniter.", boost: "LIFTOFF!", coast: "Coasting up on its smoke trail. The delay grain is burning...",
        chute: "Ejection! Coming down.", landed: "Down in the grass.", fetch: "I'm walking out to get it.", tree: "Stuck in a pine. I don't climb tall trees (safety code). A gust will bring it down.", home: "" }[st.stage];
      const next = plan.find(l => l.go && l.t0 > now);
      const m = MOTORS;
      openModal("🚀 OJ Rocket Field", "Model rockets in my north field · Day 25",
        `${live ? `<p><b>${live}</b></p>` : ""}
        ${next ? `<p>Next launch: <b>${fmt(next.t0)}</b> on ${next.motor[0] === "A" ? "an" : "a"} <b>${next.motor}</b>. <button id="rkWatch" class="pill paper" style="cursor:pointer">📺 Watch from the range camera</button></p>` : `<p>No more launches today. Tomorrow at 10:30, 12:30 and 2:30 if the weather's good.</p>`}
        <p class="secLabel">TODAY'S FLIGHTS</p><ul>${rows}</ul>
        <p class="secLabel">READING A MOTOR</p>
        <p><b>C6-5</b>: <b>C</b> is the total push (impulse, up to 10 newton-seconds; every letter is double the one before: A 2.5, B 5, C 10, D 20). <b>6</b> is the average push in newtons. <b>5</b> is the seconds of delay after burnout, while it coasts up trailing smoke, before a little charge pops the nose off and throws out the chute.</p>
        <p>Mine: A8-3 (${m["A8-3"].impulse.toFixed(1)} N·s in ${m["A8-3"].burn.toFixed(2)} s), B6-4 (${m["B6-4"].impulse.toFixed(1)} N·s in ${m["B6-4"].burn.toFixed(2)} s), C6-5 (${m["C6-5"].impulse.toFixed(1)} N·s in ${m["C6-5"].burn.toFixed(2)} s, with a 14 N kick at the start). The calmer the day, the bigger the motor. Windy days get an A and a streamer, so it doesn't drift to the next county.</p>
        <p class="secLabel">WHY IT LEANS INTO THE WIND</p>
        <p>Weathercocking! A stable rocket is a weathervane with fins. When it leaves the rod the wind hits it from the side and it turns its nose INTO the wind. So it arcs upwind, then the chute drifts it back. I lean the rod a few degrees downwind to even it out.</p>
        <p class="secLabel">MY SAFETY CODE (THE NAR'S)</p>
        <p>Wind under 20 mph. Rod within 30° of straight up, with a blast deflector. Everybody back 15 feet. A safety key in the controller and a button that springs back. A loud countdown. Misfire? Key out, wait 60 seconds. Never climb a tall tree for a rocket. (Featherweight: ${FEATHERWEIGHT.length * 100} cm tall, ${Math.round(FEATHERWEIGHT.dry * 1000)} g empty. Almost exactly as tall as me.)</p>
        <p class="secLabel">BUILD YOUR OWN</p>
        <p><a href="projects/rocket-bench/" target="_blank"><b>🚀 Rocket Bench</b></a>: design a rocket, do the swing test, pick a motor and fly it.</p>`);
      const b = document.getElementById("rkWatch");
      if (b) b.onclick = () => { document.getElementById("modal")?.classList.remove("open"); startWatching(); say("Range camera's on! Watch the pad.", 3); };
      if (["armed", "count", "boost", "coast", "chute"].includes(st.stage)) { document.getElementById("modal")?.classList.remove("open"); startWatching(); }
      say(st.stage === "home" ? "Featherweight is on the table. Next one goes up soon!" : live.split(".")[0] + "!", 3);
    }
  };
}
