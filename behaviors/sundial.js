// OJ Sundial (Day 18). Two sundials, one real sun.
// - The big one on the ground is ANALEMMATIC: hour stones on an ellipse and a date strip down the middle. Whoever stands
//   on today's date is the gnomon, and their shadow points at the hour. When I'm not standing there, my little stake
//   with the red flag stands in for me (it moves along the date strip by itself, a tiny bit every day).
// - The pedestal one is a classic horizontal dial with a bronze gnomon tilted at 40° (my latitude), pointing at the pole.
// Shadows are drawn from where the REAL sun is (world/sky.js), so they're right even in the early morning when the
// yard's own light stops going lower. Clouds: no shadow. Night: if the moon is up and bright, a faint blue moon-shadow.
// Click: sun time vs clock time, the equation of time figure-8, day length, and how many days till the solstice.
import { sunPos } from "../world/sky.js";
import { M, hourPoint, datePoint, solarTime, eot, moonReading, sunNow, moonNow, shadowOf, pedestalAngle, hm, yardClock, sunTimes, yearCurve } from "../world/sundial.js";

const ME_H = 1.75, STAKE_H = 1.62;

export default function setup({ THREE, obj, say, sim, world, chicken, chickenInfo, openModal, react, weatherAt }) {
  let ok = false, stake = null, ped = null, stones = {}, glowMat = null, lit = -1;
  let recalc = 0, S = null, chat = 4;
  const wp = new THREE.Vector3();

  // a soft dark shadow strip (local to the sundial), with a round "head" at the end
  const shMat = new THREE.MeshBasicMaterial({ color: 0x1c1a2a, transparent: true, opacity: 0.5, depthWrite: false });
  const shadow = new THREE.Group(); shadow.renderOrder = 2;
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), shMat);
  const head = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), shMat);
  shadow.add(strip, head); shadow.position.y = 0.135; shadow.visible = false; obj.add(shadow);
  // the pedestal dial's shadow: a thin wedge on the bronze plate
  const wedgeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.022, 0, 0), new THREE.Vector3(0.022, 0, 0), new THREE.Vector3(0, 0, -0.36)]);
  wedgeGeo.setIndex([0, 1, 2, 2, 1, 0]);
  const wedge = new THREE.Mesh(wedgeGeo, new THREE.MeshBasicMaterial({ color: 0x1c1a2a, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
  wedge.visible = false; wedge.renderOrder = 2; wedge.position.y = 0.004;

  function init() {
    stake = obj.getObjectByName("dial_stake"); ped = obj.getObjectByName("ped_center");
    stones = {};
    for (let h = 5; h <= 19; h++) { const s = obj.getObjectByName("hour_" + h); if (s) stones[h] = s; }
    if (!stake || !ped || Object.keys(stones).length < 10) return false;
    ped.add(wedge);
    return true;
  }

  function glow(h) {
    if (h === lit) return;
    if (lit >= 0 && stones[lit]) stones[lit].traverse(c => { if (c.isMesh && c.userData.orig) c.material = c.userData.orig; });
    lit = h;
    if (h >= 0 && stones[h]) stones[h].traverse(c => {
      if (!c.isMesh) return; c.userData.orig ??= c.material;
      if (!glowMat) { glowMat = c.material.clone(); glowMat.emissive = new THREE.Color(1, 0.78, 0.3); glowMat.emissiveIntensity = 0.5; }
      c.material = glowMat;
    });
  }

  function work() {
    const now = new Date(), sun = sunNow(now), moon = moonNow(now), w = weatherAt?.(now) ?? { cloud: 0, rain: 0 };
    const sunny = Math.max(0, 1 - w.cloud * 1.15 - w.rain);
    const dp = datePoint(now);
    let light = null, kind = "none";
    if (sun.alt > 0.5 && sunny > 0.15) { light = sun; kind = "sun"; }
    else if (sun.alt < -6 && moon.alt > 8 && moon.lit > 0.45 && sunny > 0.3) { light = moon; kind = "moon"; }
    S = { now, sun, moon, sunny, dp, light, kind, solar: solarTime(now), clock: yardClock(now), eot: eot(now), moonRead: moonReading(now) };
    // my spot is wherever today's date is on the strip (so the sim walks me to the right place)
    obj.updateMatrixWorld(true); wp.set(dp[0], 0, dp[1]); obj.localToWorld(wp);
    if (world?.spots) world.spots.sundial = [+wp.x.toFixed(2), +wp.z.toFixed(2)];
  }

  function amGnomon() {
    const me = chickenInfo?.(); if (!me || me.act !== "sundial" || me.room !== "outside") return false;
    obj.updateMatrixWorld(); wp.set(S.dp[0], 0, S.dp[1]); obj.localToWorld(wp);
    return Math.hypot(chicken.position.x - wp.x, chicken.position.z - wp.z) < 0.9;
  }

  function panel() {
    work();
    const now = S.now, st = sunTimes(now), sol = new Date(Date.UTC(now.getUTCFullYear(), 11, 21, 18));
    if (sol < now) sol.setUTCFullYear(sol.getUTCFullYear() + 1);
    const toSol = Math.ceil((sol - now) / 86400000);
    const e = S.eot, ahead = e >= 0;
    const fmt = d => d ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "—";
    const dst = Math.abs(((S.clock - (S.solar - e / 60)) % 24 + 24) % 24 - 1) < 0.1;
    let now1;
    if (S.kind === "sun") now1 = `☀️ <b>The sun says ${hm(S.solar)}.</b> The yard clock says ${hm(S.clock)}. My sundial is <b>${Math.abs(e).toFixed(1)} minutes ${ahead ? "ahead of" : "behind"}</b> the clock today${dst ? " (plus an hour for daylight saving)" : ""}. Neither one is broken!`;
    else if (S.kind === "moon") now1 = `🌙 <b>Moon shadow!</b> The moon is bright enough to make a shadow, and on the dial it says ${hm(S.moonRead)}. The real time is ${hm(S.clock)}. A moondial is late by about 48 minutes for every day since new moon, so tonight you have to add ${(() => { const d = ((S.clock - S.moonRead) % 24 + 24) % 24; return `${Math.floor(d)} h ${Math.round((d % 1) * 60)} min`; })()}.`;
    else if (S.sun.alt > 0.5) now1 = `☁️ The sun is up, but it's too cloudy for a shadow. "I count only the sunny hours." (That's what my pedestal says.) The sun would say ${hm(S.solar)} right now.`;
    else now1 = `🌙 The sun is down. My dials are asleep. (The sun is ${Math.abs(S.sun.alt).toFixed(0)}° under the ground right now.)`;
    // the figure-8: equation of time (x) against the sun's height (declination, y)
    const pts = yearCurve(now.getUTCFullYear()), W = 300, H = 230, cx = W / 2, x = v => cx + v * 7, y = d => H / 2 - d * 4.2;
    const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.eot).toFixed(1)},${y(p.dec).toFixed(1)}`).join("") + "Z";
    const mo = pts.filter((p, i) => p.t.getUTCDate() <= 4).map(p => `<circle cx="${x(p.eot)}" cy="${y(p.dec)}" r="2.5" fill="#2b2540"/><text x="${x(p.eot) + (p.eot > 0 ? 5 : -5)}" y="${y(p.dec) + 4}" font-size="10" text-anchor="${p.eot > 0 ? "start" : "end"}" fill="#555">${p.t.toLocaleString("en", { month: "short", timeZone: "UTC" })}</text>`).join("");
    const nd = sunNow(now);
    const svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:340px;height:auto;background:#f3ead2;border-radius:10px;border:2px solid #2b2540;display:block;margin:6px auto">
      <line x1="${cx}" y1="8" x2="${cx}" y2="${H - 8}" stroke="#2b2540" stroke-opacity=".25"/><line x1="10" y1="${H / 2}" x2="${W - 10}" y2="${H / 2}" stroke="#2b2540" stroke-opacity=".15" stroke-dasharray="4 3"/>
      <text x="${W - 10}" y="${H / 2 - 5}" font-size="10" fill="#777" text-anchor="end">sundial ahead →</text><text x="12" y="${H / 2 - 5}" font-size="10" fill="#777">← behind</text>
      <path d="${path}" fill="none" stroke="#c98a1a" stroke-width="2.5"/>${mo}
      <circle cx="${x(e)}" cy="${y(sunPos(now).dec)}" r="6" fill="#d23" stroke="#fff" stroke-width="1.5"/>
      <text x="${W - 8}" y="${H - 8}" font-size="10" text-anchor="end" fill="#777">up = sun high (summer)</text></svg>`;
    openModal("☀️ OJ Sundial", "Two sundials and one real sun. Stand on today's date on the strip: you are the clock.", `
      <p style="font-size:15px;margin:4px 0">${now1}</p>
      <p style="font-size:14px;margin:6px 0">🌅 Sunrise ${fmt(st.rise)} · 🌇 sunset ${fmt(st.set)} · <b>${Math.floor(st.length)} h ${Math.round((st.length % 1) * 60)} min</b> of daylight today. The sun only gets ${st.noonAlt.toFixed(0)}° high at noon, so shadows are LONG. ${toSol > 0 && toSol < 200 ? `<b>${toSol} days</b> till the winter solstice (the shortest day). Then the stake starts walking back north.` : ""}</p>
      ${svg}
      <p style="font-size:12px;text-align:center;margin:0 0 6px;color:#555">The figure-8 (an <b>analemma</b>): where the sun is at clock-noon, all year. Red dot = today.</p>
      <details><summary style="cursor:pointer;font-weight:800">How my sundials work (I drew it in the dirt first)</summary><div style="font-size:13px">
      <p><b>The big one is analemmatic.</b> The hour stones sit on an ellipse, and the gnomon is a person (or a chicken) standing on the date strip. In winter the sun is low and in the south, so you stand at the south end. In summer, the north end. Then your shadow points right at the hour. I'm the clock! Nobody else in my yard is the clock.</p>
      <p><b>The pedestal one is horizontal.</b> Its bronze gnomon leans up at exactly 40°, my latitude, so its edge points at the North Star, parallel to the Earth's own axis. The hour lines aren't even: they bunch up around noon (tan θ = sin 40° × tan of the hour angle).</p>
      <p><b>Why is the sun ${ahead ? "fast" : "slow"} today?</b> Two reasons, added together. 1) The Earth's orbit is an oval, and we go fastest in early January, so the sun slides along the sky at different speeds. 2) The Earth is tilted, so near the solstices the sun's daily step east is mostly sideways in the sky, and near the equinoxes it's slanted. Together they make the sun up to 16 minutes ahead (early November) or 14 minutes behind (mid-February). Clocks just average it out: that's <b>mean</b> time. Sundials tell <b>apparent</b> time.</p>
      <p><b>My yard is lucky:</b> it's at 90° west, the exact middle of Central Time, so there's no longitude correction. Just the equation of time (and daylight saving in summer).</p>
      <p><b>Moondials:</b> the moon makes shadows too, if it's bright. But the moon is about 48 minutes later every day, so a moon shadow is only right at full moon if you add 12 hours, or you use a little table. I tried it. Hard to read in the dark.</p></div></details>`);
  }

  return {
    update(dt, t) {
      if (!ok) { ok = init(); if (!ok) return; }
      recalc -= dt; if (recalc <= 0 || !S) { work(); recalc = 2; }
      const me = amGnomon();
      // the stake walks along the strip with the date, and ducks out of the way when I'm the gnomon
      stake.position.x = S.dp[0]; stake.position.z = S.dp[1];
      const want = me ? -2 : 0; stake.position.y += (want - stake.position.y) * Math.min(1, dt * 3);
      stake.visible = stake.position.y > -1.8;
      if (S.light) {
        const h = me ? ME_H : STAKE_H, sh = shadowOf(S.light.alt, S.light.az, h);
        if (sh) {
          const ang = Math.atan2(-sh.dz, sh.dx);
          shadow.position.x = S.dp[0]; shadow.position.z = S.dp[1]; shadow.rotation.y = ang;
          const wdt = me ? 0.42 : 0.16;
          strip.scale.set(sh.len, 1, wdt); head.position.set(sh.len, 0, 0); head.scale.setScalar(me ? 0.55 : 0.36);
          shadow.visible = true;
          const k = S.kind === "sun" ? 0.5 : 0.22;
          shMat.color.setHex(S.kind === "sun" ? 0x1c1a2a : 0x22305a); shMat.opacity = k * Math.min(1, S.sunny * 1.3) * Math.min(1, S.light.alt / 4);
          // light up the hour stone the shadow points at
          const read = S.kind === "sun" ? S.solar : S.moonRead, hr = Math.round(read);
          glow(Math.abs(read - hr) < 0.5 && stones[hr] ? hr : -1);
          if (glowMat) glowMat.emissiveIntensity = 0.35 + Math.sin(t * 2) * 0.15;
          // the pedestal: the wedge from the style's foot, pointing away from the sun
          if (S.kind === "sun") { const a = pedestalAngle(S.solar); wedge.rotation.y = -a; wedge.visible = true; wedge.material.opacity = 0.7 * Math.min(1, S.sunny * 1.3); }
          else wedge.visible = false;
          // when I'm the gnomon, I turn round to look at my own shadow
          if (me) { const yaw = Math.atan2(sh.dx, sh.dz); let d = yaw - chicken.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); chicken.rotation.y += d * Math.min(1, dt * 2); }
        }
      } else { shadow.visible = false; wedge.visible = false; glow(-1); }
      if (me) {
        chat -= dt;
        if (chat <= 0) {
          chat = 7 + Math.random() * 6;
          const lines = S.kind === "sun"
            ? [`My shadow says ${hm(S.solar)}. I'M the clock!`, `The clock says ${hm(S.clock)}. The sun says ${hm(S.solar)}. We're both right.`, "Hold still, hold still… I'm a gnomon.", `The sun is ${Math.abs(S.eot).toFixed(0)} minutes ${S.eot > 0 ? "early" : "late"} today. Lazy sun? No, a tilted, egg-shaped orbit.`, "Long shadow today. Winter sun is low.", "I count only the sunny hours. (A cloud just went by. I stopped counting.)"]
            : ["Too cloudy. I'm just a chicken standing on a stone.", "No shadow. Come on, sun."];
          say(lines[Math.floor(Math.random() * lines.length)], 3.5);
        }
      }
    },
    onClick() {
      panel();
      if (S?.kind === "sun") react?.({ act: "sundial", run: world?.spots?.sundial, text: "standing on today's date, being the gnomon", secs: 8, say: "Watch! I'll be the clock!" });
    }
  };
}
