// OJ Marble Machine (Day 17). I walk in the treadwheel (like the old Guildford crane), the cups on its back rim scoop
// clay marbles out of the trough and tip them out at the top (a noria). Then: two long ramps, a vortex funnel, a
// xylophone staircase, and a 3-bit marble COUNTER: rockers worth 1, 2 and 4. A 0 flips to 1 and the marble is done;
// a 1 flips to 0 and the marble rolls on to the next rocker (a carry!). When it rolls over from 7 to 0: the bell.
// Visitors click to give the wheel a shove (it turns on its own for a bit).
import { R, WC, CUPS, PICK, LIFT, BITS, NOTES, SLOT, TROUGH, troughZ, cupPos, trip, tripAt } from "../world/marbles.js";

let ac = null, rumble = null;
const unlock = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) { /* no sound */ } };
addEventListener("pointerdown", unlock);

function noiseBuf() { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
function clack(vol, freq = 2400) {
  if (!ac || vol < 0.01) return; const t = ac.currentTime;
  const s = ac.createBufferSource(); s.buffer = noiseBuf(); const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 3;
  const g = ac.createGain(); g.gain.setValueAtTime(vol * 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + 0.08);
}
function tone(vol, freq, partials, decay) {
  if (!ac || vol < 0.01) return; const t = ac.currentTime;
  for (const [mul, amp, dk] of partials) {
    const o = ac.createOscillator(); o.frequency.value = freq * mul; const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * amp, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + decay * dk);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + decay * dk + 0.05);
  }
}
// a wooden bar: the fundamental plus the 4x overtone a marimba maker tunes in by carving the bar's belly out
const xylo = (vol, f) => tone(vol * 0.35, f, [[1, 1, 1], [4, 0.25, 0.3], [10.0, 0.06, 0.1]], 0.7);
const bell = vol => tone(vol * 0.3, 1046.5, [[1, 1, 1], [2.0, 0.5, 0.7], [2.76, 0.4, 0.5], [5.4, 0.15, 0.25], [0.5, 0.3, 1.2]], 2.6);

const COLORS = ["#c8452f", "#2f6db5", "#e8b23a", "#4d9a4e", "#8a4fb0", "#e07a2c", "#2a9a9a", "#d9cfb8"];
const NAMES = ["Tomato", "Bluebell", "Yolk", "Pea", "Plum", "Pumpkin", "Teal", "Jupiter Jr. II"];

export default function setup({ THREE, obj, say, sim, camera, chicken, viewRoom }) {
  let ok = false, wheel, bell3, bits = [], bars = [], sign = null, signCtx, signTex;
  const wob = new Array(5).fill(0); let bellSwing = 0;
  const S = { phi: 0, omega: 0, push: 0, bits: [0, 0, 0], shown: [0, 0, 0], count: 0, rolls: 0, laps: 0 };
  const marbles = []; // { mesh, mode: queue|cup|run, x (queue), cup, lifted, trip, t }
  const queue = [];
  const wp = new THREE.Vector3(), tread = new THREE.Vector3();

  const L = (p, out = new THREE.Vector3()) => out.set(p[0], p[2], -p[1]); // machine (Blender) coords -> the model's local three coords
  const near = () => {
    if (viewRoom && viewRoom() !== "outside") return 0;
    obj.getWorldPosition(wp); const d = camera.position.distanceTo(wp);
    return Math.max(0, Math.min(1, 1 - (d - 12) / 30));
  };

  function swirl(color) {
    const c = document.createElement("canvas"); c.width = 64; c.height = 32; const x = c.getContext("2d");
    x.fillStyle = color; x.fillRect(0, 0, 64, 32);
    x.strokeStyle = "rgba(255,248,230,0.75)"; x.lineWidth = 3;
    for (let k = 0; k < 3; k++) { x.beginPath(); for (let i = 0; i <= 64; i += 2) x.lineTo(i, 16 + Math.sin(i / 64 * Math.PI * 2 * 2 + k * 2.1) * 9 + (k - 1) * 4); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  function init() {
    wheel = obj.getObjectByName("wheel"); bell3 = obj.getObjectByName("bell");
    bits = [0, 1, 2].map(i => obj.getObjectByName("bit" + i)); bars = [0, 1, 2, 3, 4].map(i => obj.getObjectByName("bar" + i));
    if (!wheel || bits.some(b => !b) || bars.some(b => !b)) return false;
    bars.forEach(b => b.userData.y0 = b.position.y);
    marbles.forEach(m => obj.remove(m.mesh)); marbles.length = 0; queue.length = 0;
    const geo = new THREE.SphereGeometry(R, 20, 14);
    COLORS.forEach((c, i) => {
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: swirl(c), roughness: 0.45 }));
      mesh.castShadow = true; mesh.name = "marble-" + i; obj.add(mesh);
      const m = { mesh, i, mode: "queue", x: TROUGH[1][0] + i * SLOT, cup: -1, lifted: 0, trip: null, t: 0, last: null };
      marbles.push(m); queue.push(m);
    });
    // the chalkboard count: a canvas just in front of the board
    const cs = obj.getObjectByName("count_sign");
    if (cs) {
      const c = document.createElement("canvas"); c.width = 256; c.height = 192; signCtx = c.getContext("2d");
      signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace;
      sign = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.76), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }));
      L([2.9, 0.195, 2.3], sign.position); obj.add(sign); drawSign();
    }
    return (ok = true);
  }

  function drawSign() {
    if (!signCtx) return; const x = signCtx;
    x.fillStyle = "#29332e"; x.fillRect(0, 0, 256, 192);
    x.fillStyle = "#f2efe2"; x.textAlign = "center"; x.font = "bold 22px Georgia, serif"; x.fillText("COUNT", 128, 30);
    x.font = "16px Georgia, serif"; x.fillStyle = "#b9c4bc";
    ["4", "2", "1"].forEach((s, k) => x.fillText(s, 68 + k * 60, 58));
    x.font = "bold 58px Georgia, serif";
    [2, 1, 0].forEach((b, k) => { x.fillStyle = S.shown[b] ? "#f6c84a" : "#f2efe2"; x.fillText(String(S.shown[b]), 68 + k * 60, 112); });
    const n = S.shown[0] + 2 * S.shown[1] + 4 * S.shown[2];
    x.fillStyle = "#f2efe2"; x.font = "bold 26px Georgia, serif"; x.fillText("= " + n, 128, 150);
    x.font = "14px Georgia, serif"; x.fillStyle = "#b9c4bc"; x.fillText(`marbles today: ${S.laps}   dings: ${S.rolls}`, 128, 178);
    signTex.needsUpdate = true;
  }

  function sound(s, seg, vol) {
    if (!s || vol <= 0) return;
    if (s === "clack" || s === "tip") clack(vol, 1800 + Math.random() * 1200);
    else if (s === "plop") clack(vol, 700);
    else if (s === "note") { xylo(vol, NOTES[seg.note]); wob[seg.note] = 1; }
    else if (s === "flip") { clack(vol, 3200); }
    else if (s === "bell") { bell(vol); bellSwing = 1; S.rolls++; drawSign(); }
  }

  const spinQ = new THREE.Quaternion(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), np = new THREE.Vector3();
  function moveTo(m, p) { // move a marble and spin it the right amount for the distance it rolled
    L(p, np);
    if (m.last) { d.subVectors(np, m.last); const len = d.length(); if (len > 1e-5 && len < 0.5) { axis.crossVectors(up, d).normalize(); spinQ.setFromAxisAngle(axis, len / R); m.mesh.quaternion.premultiply(spinQ); } }
    m.mesh.position.copy(np); (m.last ??= new THREE.Vector3()).copy(np);
  }

  return {
    update(dt, t) {
      if (!ok && !init()) return;
      dt = Math.min(dt, 0.1);
      const vol = ac ? near() : 0;
      // is somebody walking the wheel? (me, in the "marbles" action, standing on the treads)
      tread.set(WC[0], 0.2, 0.55); obj.localToWorld(tread);
      const walking = sim.act === "marbles" && Math.hypot(chicken.position.x - tread.x, chicken.position.z - tread.z) < 0.9 && chicken.position.y > 0.05;
      if (S.push > 0) S.push -= dt;
      const target = walking ? (2 * Math.PI) / 11 : S.push > 0 ? (2 * Math.PI) / 9 * Math.min(1, S.push / 3) : 0;
      S.omega += (target - S.omega) * Math.min(1, dt * 1.5);
      const dphi = S.omega * dt; S.phi += dphi;
      wheel.rotation.z = -S.phi;
      if (S.omega > 0.05 && vol > 0 && Math.floor((S.phi - dphi) / (Math.PI / 18)) !== Math.floor(S.phi / (Math.PI / 18))) clack(vol * 0.25, 600); // the wheel's slats creak past

      // cups: scoop at PICK, lift LIFT radians, tip out onto ramp 1
      for (let k = 0; k < CUPS; k++) {
        const a0 = (k * 2 * Math.PI) / CUPS;
        const before = ((a0 + S.phi - dphi) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), now = ((a0 + S.phi) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        if (dphi > 0 && before < PICK && now >= PICK && queue.length && queue[0].x <= TROUGH[1][0] + 0.03 && !marbles.some(m => m.mode === "cup" && m.cup === k)) {
          const m = queue.shift(); m.mode = "cup"; m.cup = k; m.lifted = 0; clack(vol * 0.6, 1400);
        }
      }
      for (const m of marbles) {
        if (m.mode === "cup") {
          m.lifted += dphi;
          const a = (m.cup * 2 * Math.PI) / CUPS + S.phi;
          const p = cupPos(a); p[0] -= Math.sin(a) * 0.1; p[2] -= Math.cos(a) * 0.1; // sits just inside the cup
          moveTo(m, p);
          if (m.lifted >= LIFT) {   // over the top: tip out!
            const tr = trip(S.bits); S.bits = tr.bits; m.trip = tr; m.t = 0; m.mode = "run"; m.seg = null;
          }
        } else if (m.mode === "run") {
          m.t += dt;
          const { pos, seg } = tripAt(m.trip, m.t);
          if (seg !== m.seg) {
            m.seg = seg; sound(seg.sound, seg, vol);
            if (seg.flip !== undefined) { S.shown[seg.flip] = seg.to; drawSign(); }
          }
          moveTo(m, pos);
          if (m.t >= m.trip.dur) { m.mode = "queue"; m.x = m.trip.out; queue.push(m); S.laps++; drawSign(); }
        } else { // in the trough: roll left until we bump into the marble in front (or the cups)
          const idx = queue.indexOf(m);
          const stop = idx === 0 ? TROUGH[1][0] : queue[idx - 1].x + SLOT;
          if (m.x > stop) m.x = Math.max(stop, m.x - dt * 1.3);
          moveTo(m, [m.x, 0, troughZ(m.x)]);
        }
      }
      // rockers ease toward their bit, bars wobble, bell swings
      bits.forEach((b, k) => { const want = S.shown[k] ? 0.32 : -0.32; b.rotation.z += (want - b.rotation.z) * Math.min(1, dt * 14); });
      bars.forEach((b, i) => { wob[i] *= Math.exp(-dt * 9); b.position.y = b.userData.y0 + Math.sin(t * 70) * 0.012 * wob[i]; });
      bellSwing *= Math.exp(-dt * 1.2); if (bell3) bell3.rotation.z = Math.sin(t * 7) * 0.35 * bellSwing;

    },
    onClick() {
      unlock(); S.push = 14;
      const n = S.shown[0] + 2 * S.shown[1] + 4 * S.shown[2];
      const lines = [
        `Whee! You gave it a shove! The counter says ${S.shown[2]}${S.shown[1]}${S.shown[0]}. That's ${n} in binary!`,
        "Watch the funnel: the closer it gets to the hole, the FASTER it goes round. Like a skater pulling her wings in.",
        "A 0 flips to 1 and the marble's done. A 1 flips to 0 and the marble rolls on. That's how you carry a 1!",
        "Seven, then... DING! Back to zero. That's the bell.",
        "Usually I'm the motor. I walk in the wheel like a crane worker in 1300. Today you're the motor!",
        "I baked these marbles in my oven. Clay ones are called commies. Mine are called Tomato, Bluebell, Yolk, Pea…"
      ];
      say(lines[Math.floor(Math.random() * lines.length)]);
    }
  };
}
