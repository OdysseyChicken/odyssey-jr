// OJ Observatory (Day 29): a little domed observatory in the far southeast corner (dark skies, away from my coop's window).
// world/observatory.js decides on the clock what's worth looking at (Jupiter first, then Saturn, the Moon, Mars, Venus),
// and whether the dome is open (dark, not too cloudy, no rain). Here:
// - the dome TURNS on its ring to put the slit in front of the target (slow, like a real one), and the shutter rolls up
//   and over the top to open it (about 40 s);
// - a brass refractor on a fork mount points through the slit at the real target's height;
// - a red lamp by the door (red keeps your night eyes) and a faint red glow inside when it's open;
// - click it for the eyepiece: Jupiter with its four moons where they really are right now, Saturn's rings at their real
//   tilt, and the Moon's real phase.
import { observatoryAt, galileanMoons, saturnRings, targets, MOONS } from "../world/observatory.js";
import { drawJupiter, drawSaturn, drawMoon } from "../world/eyepiece.js";

const D = Math.PI / 180;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export default function setup({ THREE, obj, world, openModal, say }) {
  // the model can finish loading AFTER setup runs, so the named parts are looked up again until they're there
  let dome = null, shutter = null, lamp = null, lampMat = null, hooked = false;

  // ---- the telescope: a fork mount (turns round = azimuth) holding a brass tube (tips up = altitude)
  const navy = new THREE.MeshStandardMaterial({ color: 0x23305e, roughness: 0.55, metalness: 0.2 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd2a24a, roughness: 0.3, metalness: 0.7 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.6 });
  const lens = new THREE.MeshStandardMaterial({ color: 0x3a5a9a, roughness: 0.05, metalness: 0.2, emissive: 0x0a1430 });
  const yoke = new THREE.Group();
  yoke.position.set(0, 1.86, 0);   // on top of the pier (obs_mount in the model)
  obj.add(yoke);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.12, 20), navy); base.position.y = 0.06; yoke.add(base);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.16), navy); arm.position.set(sx * 0.21, 0.4, 0); yoke.add(arm);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14), brass); knob.rotation.z = Math.PI / 2; knob.position.set(sx * 0.26, 0.66, 0); yoke.add(knob);
  }
  const tilt = new THREE.Group(); tilt.position.y = 0.66; yoke.add(tilt);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 2.1, 24), brass); tube.rotation.x = Math.PI / 2; tube.position.z = 0.55; tilt.add(tube);
  const dew = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.15, 0.42, 24, 1, true), navy); dew.material.side = THREE.DoubleSide;
  dew.rotation.x = Math.PI / 2; dew.position.z = 1.72; tilt.add(dew);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), lens); glass.position.z = 1.6; tilt.add(glass);
  for (const z of [-0.2, 0.55, 1.3]) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 8, 24), navy); band.position.z = z; tilt.add(band); }
  const focuser = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 16), black); focuser.rotation.x = Math.PI / 2; focuser.position.z = -0.6; tilt.add(focuser);
  const diag = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), black); diag.position.z = -0.78; tilt.add(diag);
  const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.16, 12), black); eyepiece.position.set(0, 0.11, -0.78); tilt.add(eyepiece);
  const finder = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 12), brass); finder.rotation.x = Math.PI / 2; finder.position.set(0.13, 0.15, 0.3); tilt.add(finder);
  // a little step stool by the pier for a short chicken
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.35, 16), new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.8 }));
  stool.position.set(0, 0.5, 0.75); obj.add(stool);

  // ---- lights: the red door lamp, and a red glow under the dome when it's open
  const doorLight = new THREE.PointLight(0xff3020, 0, 4, 1.8);
  doorLight.position.set(0.82, 1.93, 2.6); obj.add(doorLight);
  function hook() {
    dome = obj.getObjectByName("obs_dome"); shutter = obj.getObjectByName("obs_shutter"); lamp = obj.getObjectByName("obs_redlamp");
    if (!dome || !shutter) return;
    if (lamp?.material) { lampMat = lamp.material.clone(); lamp.material = lampMat; }
    hooked = true;
  }
  const inside = new THREE.PointLight(0xff2a1a, 0, 4.5, 1.6); inside.position.set(0, 2.2, 0); obj.add(inside);

  // ---- state
  let st = observatoryAt(new Date()), first = true, nextCalc = 0, domeYaw = 0, shut = 0, said = "";
  const yawFor = az => Math.PI - az * D - obj.rotation.y;   // turns local +z (the slit) to face compass bearing az

  function update(dt, t) {
    if (!hooked) hook();
    if (t > nextCalc) {
      st = observatoryAt(new Date()); nextCalc = t + 2;
      if (world) world._observatory = { open: st.open, target: st.target?.id ?? null, name: st.target?.name ?? null, why: st.why };
    }
    const wantYaw = yawFor(st.domeAz), wantShut = st.open ? 1 : 0;
    const alt = st.open ? st.alt : 8;
    if (first) { domeYaw = wantYaw; shut = wantShut; first = false; }
    // the dome turns slowly (≈ 3° a second), the shutter takes ~40 s to roll
    const dy = wrap(wantYaw - domeYaw); domeYaw += Math.sign(dy) * Math.min(Math.abs(dy), 0.055 * Math.min(dt, 0.25));
    shut += Math.sign(wantShut - shut) * Math.min(Math.abs(wantShut - shut), Math.min(dt, 0.25) / 40);
    if (dome) dome.rotation.y = domeYaw;
    if (shutter) shutter.rotation.x = -1.9 * (shut * shut * (3 - 2 * shut));
    // the telescope follows the dome round (it waits for the slit) and tips up to the target
    yoke.rotation.y = domeYaw;
    tilt.rotation.x += (-alt * D * (st.open ? 1 : 0.3) - tilt.rotation.x) * Math.min(1, dt * 0.6);
    // lamps on from dusk to dawn
    const night = st.sunAlt < -4 ? 1 : 0;
    doorLight.intensity += (night * 1.2 - doorLight.intensity) * Math.min(1, dt);
    inside.intensity = shut * night * 1.4;
    if (lampMat) lampMat.emissiveIntensity = 0.6 + night * 3;
  }

  function canvasURL(draw, w = 300, h = 300) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c.toDataURL();
  }

  function onClick() {
    const now = new Date(), s = observatoryAt(now), list = targets(now);
    const J = galileanMoons(now), ring = saturnRings(now);
    const jup = list.find(p => p.id === "jupiter"), sat = list.find(p => p.id === "saturn"), moon = list.find(p => p.id === "moon");
    const up = p => p.alt > 0 ? `<b>${Math.round(p.alt)}°</b> up` : "below the horizon";
    const why = { day: "It's daytime. The dome is parked with the slit facing south, shut tight.", twilight: "Twilight. Waiting for the sky to get properly dark (the sun 9° under).", rain: "Raining. The shutter stays SHUT. Wet lenses are sad lenses.", clouds: "Too cloudy tonight. I peeked. Grey. The dome waits.", "nothing up": "Dark and clear, but nothing I love is high enough yet.", observing: `Open! The dome's turned to <b>${s.target?.name}</b>, ${Math.round(s.alt)}° up, and I'm on my stool at the eyepiece.` }[s.why];
    const moonLine = J.moons.map(m => `<li><b>${m.name}</b>: ${m.hidden ? "hiding BEHIND Jupiter right now" : m.transit ? "crossing IN FRONT of Jupiter right now" : `${Math.abs(m.x).toFixed(1)} Jupiter-widths… well, radii, to the ${m.x > 0 ? "west" : "east"}`} · ${MOONS.find(q => q.name === m.name).note}</li>`).join("");
    const jImg = canvasURL((g, w, h) => drawJupiter(g, w, h, J.moons, { R: w / 60 }), 420, 300);
    const sImg = canvasURL((g, w, h) => drawSaturn(g, w, h, ring.B), 200, 200);
    const mImg = canvasURL((g, w, h) => drawMoon(g, w, h, moon.lit, moon.waxing), 200, 200);
    openModal("🔭 OJ Observatory", "A little domed observatory · Day 29",
      `<p>${why}</p>
      <p class="secLabel">JUPITER RIGHT NOW (${up(jup)})</p>
      <img src="${jImg}" alt="Jupiter and its four moons right now" style="width:100%;max-width:420px;border-radius:12px;display:block;margin:4px auto">
      <p style="font-size:13px">North up, west to the right (like your eye sees it). This is where the four moons really are this minute. Galileo saw them on January 7, 1610, and thought they were little stars. Then they MOVED.</p>
      <ul style="font-size:13px">${moonLine}</ul>
      <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
        <figure style="margin:0;text-align:center"><img src="${sImg}" alt="Saturn" style="width:180px;border-radius:12px"><figcaption style="font-size:12px"><b>Saturn</b> (${up(sat)}): rings tipped <b>${Math.abs(ring.B).toFixed(1)}°</b>, ${ring.B < 0 ? "south" : "north"} face. Almost edge-on! They went flat in March 2025.</figcaption></figure>
        <figure style="margin:0;text-align:center"><img src="${mImg}" alt="the Moon" style="width:180px;border-radius:12px"><figcaption style="font-size:12px"><b>The Moon</b> (${up(moon)}): ${moon.phaseName}, ${Math.round(moon.lit * 100)}% lit.</figcaption></figure>
      </div>
      <p class="secLabel">HOW A DOME WORKS</p>
      <p>The whole dome sits on a ring and turns, so the slit can face any part of the sky. The telescope points, the dome follows (big observatories call that <b>slaving</b> the dome). The shutter rolls up and over the top to open the slit. Red lamps only: white light wipes out your night eyes for half an hour.</p>
      <p class="secLabel">KEEP A NOTEBOOK LIKE GALILEO</p>
      <p><a href="projects/galileos-notebook/" target="_blank"><b>🔭 Galileo's Notebook</b></a>: scrub time and watch the moons dance, see my sketch for every night this month, and check my math against Galileo's very first nights in 1610.</p>`);
    const sayings = s.open ? [`${s.target.name}! Right there in the slit!`, "Four little stars in a line. Except they're moons.", "Don't bump the tube, don't bump the tube…"] : s.why === "day" ? ["Come back after dark. Bring a red flashlight.", "The slit's shut. Even the dome is napping."] : ["Clouds. Of course. It's December.", "Galileo had cloudy nights too. January 9, 1610. Cloudy."];
    say(sayings[Math.floor(Math.random() * sayings.length)], 3);
  }
  return { update, onClick };
}
