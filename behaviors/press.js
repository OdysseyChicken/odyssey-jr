// OJ Press (Day 26): my Albion hand press prints The Coop Courier every morning (world/courier.js writes it).
// 5:30-6:40 am is the print run: wind the carriage in with the rounce, pull the bar (the toggle straightens and the
// platen comes down), let go (the spring in the crown lifts it), wind it out, peel the sheet off and peg it on the
// drying line. All day the sheets hang there showing today's front page, and the newsstand out front has a pile.
// Click it to read the paper (projects/coop-courier/). Named parts come from the Blender model (tools/blender/build.py
// printshop): press_bar, press_platen, press_carriage, press_rounce, press_lamp.
import { editionFor, cry, MOTTO, PRICE } from "../world/courier.js";
import { daylight } from "../world/sky.js";

const RUN_START = 5 * 60 + 30, RUN_END = 6 * 60 + 40, CYCLE = 24;    // minutes; seconds per sheet
const SHEETS = 6;

export default function setup({ THREE, obj, say, world, openModal, bag }) {
  const bar = obj.getObjectByName("press_bar"), platen = obj.getObjectByName("press_platen");
  const carriage = obj.getObjectByName("press_carriage"), rounce = obj.getObjectByName("press_rounce");
  const lamp = obj.getObjectByName("press_lamp");
  const base = { bar: bar?.rotation.y ?? 0, platen: platen?.position.y ?? 0, car: carriage?.position.z ?? 0, rounce: rounce?.rotation.x ?? 0 };
  let lampMat = null;
  if (lamp?.material) { lampMat = lamp.material.clone(); lamp.material = lampMat; }
  const lampLight = new THREE.PointLight(0xffc27a, 0, 6, 1.6);
  if (lamp) { lamp.getWorldPosition(lampLight.position); obj.worldToLocal(lampLight.position); obj.add(lampLight); }

  // ---- the front page, painted on a canvas (blackletter masthead if the font loads)
  let blackletter = "Georgia, serif";
  try {
    const ff = new FontFace("OJ Blackletter", "url(https://cdn.jsdelivr.net/npm/@fontsource/unifrakturmaguntia@5/files/unifrakturmaguntia-latin-400-normal.woff2)");
    ff.load().then(f => { document.fonts.add(f); blackletter = "'OJ Blackletter', Georgia, serif"; paint(); }).catch(() => {});
  } catch {}
  const CW = 512, CH = 700;
  const can = document.createElement("canvas"); can.width = CW; can.height = CH;
  const g = can.getContext("2d");
  const tex = new THREE.CanvasTexture(can); if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  let ed = null, edDate = "";
  function wrap(text, x, y, w, lh, maxLines = 99) {
    const words = String(text).split(" "); let line = "", n = 0;
    for (const wd of words) {
      const t = line ? line + " " + wd : wd;
      if (g.measureText(t).width > w && line) { g.fillText(line, x, y); y += lh; line = wd; if (++n >= maxLines) return y; }
      else line = t;
    }
    if (line) { g.fillText(line, x, y); y += lh; }
    return y;
  }
  function paint() {
    if (!ed) return;
    g.fillStyle = "#f4eedb"; g.fillRect(0, 0, CW, CH);
    g.fillStyle = "#1b1a1f"; g.textAlign = "center"; g.textBaseline = "alphabetic";
    g.font = `64px ${blackletter}`; g.fillText("The Coop Courier", CW / 2, 78);
    g.fillRect(24, 94, CW - 48, 3); g.fillRect(24, 124, CW - 48, 1.5);
    g.font = "bold 15px Georgia, serif";
    g.textAlign = "left"; g.fillText(`No. ${ed.no}`, 28, 115);
    g.textAlign = "center"; g.fillText(ed.dateStr.toUpperCase(), CW / 2, 115);
    g.textAlign = "right"; g.fillText(PRICE.toUpperCase(), CW - 28, 115);
    g.textAlign = "center";
    g.font = "bold 46px Georgia, serif";
    let y = wrap(ed.lead.head, CW / 2, 176, CW - 50, 48, 3);
    g.font = "italic 21px Georgia, serif"; y = wrap(ed.lead.deck, CW / 2, y + 4, CW - 70, 25, 2);
    g.fillRect(150, y + 2, CW - 300, 1.5);
    // three columns of body text (small, like real print: the halftone filter turns it to a grey texture)
    g.textAlign = "left"; g.font = "15px Georgia, serif";
    const colW = (CW - 48 - 24) / 3, top = y + 24, body = [...ed.lead.body, ...ed.stories.slice(0, 4).flatMap(s => [s.head, ...s.body])].join("  ");
    const words = body.split(" "); let wi = 0;
    for (let c = 0; c < 3; c++) {
      let yy = top; const x = 24 + c * (colW + 12);
      if (c > 0) g.fillRect(x - 7, top - 14, 1, CH - top - 10);
      while (yy < CH - 20 && wi < words.length) {
        let line = "";
        while (wi < words.length && g.measureText(line + " " + words[wi]).width < colW) line += (line ? " " : "") + words[wi++];
        if (!line) line = words[wi++];
        g.fillText(line, x, yy); yy += 18;
      }
    }
    tex.needsUpdate = true;
  }

  // ---- the drying line (a cord between the awning posts) and the sheets pegged on it
  // Blender (x, y, z) -> here (x, z, -y): the awning posts stand at x = ±2.6, z = 2.95.
  const LINE_Y = 2.45, LINE_Z = 2.9;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 4.9, 5), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9 }));
  cord.rotation.z = Math.PI / 2; cord.position.set(0, LINE_Y, LINE_Z); obj.add(cord);
  const sheetGeo = new THREE.PlaneGeometry(0.56, 0.77, 1, 6); sheetGeo.translate(0, -0.385, 0);
  const sheetMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide });
  const pegMat = new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.7 });
  const sheets = [];
  for (let i = 0; i < SHEETS; i++) {
    const s = new THREE.Group(); s.position.set(-2.0 + i * 0.8, LINE_Y, LINE_Z);
    const m = new THREE.Mesh(sheetGeo, sheetMat); // the printed side faces out of the shop (+z here)
    const peg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), pegMat); peg.position.y = -0.02;
    s.add(m, peg); obj.add(s); sheets.push({ s, m, ph: i * 1.7 });
  }
  // ---- the pile on the newsstand tray (Blender tray at 1.7, -2.5, 1.04, tilted 0.35)
  const pile = new THREE.Group(); pile.position.set(1.7, 1.08, 2.5); pile.rotation.x = -Math.PI / 2 + 0.35; obj.add(pile);
  const pileTop = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.55), sheetMat); pileTop.position.z = 0.05;
  const pileBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, 0.1), new THREE.MeshStandardMaterial({ color: 0xece4cc, roughness: 0.95 }));
  pile.add(pileBody, pileTop);
  // the printed sheet riding on the carriage's tympan during the run
  const onPress = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshStandardMaterial({ color: 0xf6f0de, roughness: 0.95 }));
  onPress.rotation.x = -Math.PI / 2;
  if (carriage) { onPress.position.set(0, 0.035, 0.87); carriage.add(onPress); }

  // one pull of the press, t = 0..1: carriage in, bar over, platen down, release, carriage out
  const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  function pose(t) {
    const inn = ease(t / 0.25) - ease((t - 0.7) / 0.25);           // carriage wound in, then out
    const pull = ease((t - 0.3) / 0.15) - ease((t - 0.5) / 0.15);  // bar pulled, held, let go
    if (carriage) carriage.position.z = base.car - inn * 0.85;
    if (rounce) rounce.rotation.x = base.rounce + inn * Math.PI * 2.2;
    if (bar) bar.rotation.y = base.bar + pull * 1.05;
    if (platen) platen.position.y = base.platen - pull * 0.06;
  }
  let manual = -1;     // a pull someone asked for (click), seconds since it started
  let lastMin = -1;

  return {
    update(dt, t) {
      const now = new Date(), mins = now.getHours() * 60 + now.getMinutes(), key = now.toLocaleDateString("en-CA");
      if (key !== edDate) { edDate = key; ed = editionFor(now); paint(); world._press = { headline: ed.lead.head, no: ed.no }; }
      const running = mins >= RUN_START && mins < RUN_END;
      world._press.running = running;
      // the pull
      if (manual >= 0) { manual += dt; pose(manual / 6); if (manual > 6) { manual = -1; pose(0); } }
      else if (running) { const secs = (now - new Date(now).setHours(5, 30, 0, 0)) / 1000; pose((secs % CYCLE) / CYCLE * 1.25); }
      else pose(0);
      onPress.visible = running || manual >= 0;
      // sheets: none before the run; they get pegged up one by one during it; down at 10 pm (sold out!)
      if (mins !== lastMin) {
        lastMin = mins;
        const up = mins < RUN_START || mins >= 22 * 60 ? 0 : running ? Math.min(SHEETS, Math.floor((mins - RUN_START) / ((RUN_END - RUN_START) / SHEETS)) + 1) : SHEETS;
        sheets.forEach((sh, i) => sh.s.visible = i < up);
        // the pile shrinks through the day as the yard buys its papers (one acorn each)
        const left = mins < RUN_END ? (mins >= RUN_START ? 0.3 : 0) : Math.max(0.15, 1 - (mins - RUN_END) / (15 * 60));
        pile.visible = left > 0; pile.scale.z = Math.max(0.2, left);
        const night = 1 - daylight(now);
        if (lampMat) lampMat.emissiveIntensity = 0.3 + night * 3.2 + (running ? 1.5 : 0);
        lampLight.intensity = night * 2.2 + (running ? 1.2 : 0);
      }
      // the sheets sway a little in the wind
      for (const sh of sheets) sh.s.rotation.x = Math.sin(t * 1.3 + sh.ph) * 0.06 + 0.04;
    },
    onClick() {
      const now = new Date();
      if (!ed) ed = editionFor(now);
      if (manual < 0) manual = 0;
      const top = ed.stories.slice(0, 3).map(s => `<li><b>${s.head.charAt(0) + s.head.slice(1).toLowerCase()}</b>: ${s.deck}</li>`).join("");
      openModal("🗞️ OJ Press", "Home of The Coop Courier · Day 26",
        `<p style="font-size:20px;margin:4px 0"><b>${ed.lead.head}</b></p><p><i>${ed.lead.deck}</i></p>
        <p>Today's paper is <b>No. ${ed.no}</b>, ${ed.dateStr}. Price: ${PRICE.toLowerCase()}. <i>"${MOTTO}."</i></p>
        <p><a href="projects/coop-courier/" target="_blank"><b>🗞️ Read today's Coop Courier</b></a> (and set your own headline in real type, one letter at a time)</p>
        <p class="secLabel">ALSO IN TODAY'S PAPER</p><ul>${top}</ul>
        <p class="secLabel">HOW MY PRESS WORKS</p>
        <p>It's an <b>Albion</b>, the kind Richard Cope made in London around 1820. No big screw like Gutenberg's: when I pull the <b>bar</b>, two little arms inside (a <b>toggle</b>) straighten out and shove the <b>platen</b> down hard onto the paper. Let go and a spring in the <b>crown</b> (under my gold acorn) lifts it back up.</p>
        <p>Before that: the letters are <b>set by hand</b> from a type case (little letters in the LOWER case, capitals in the UPPER case: that's where the words come from!), locked into an iron frame (the <b>chase</b>) with wooden <b>furniture</b> and wedges called <b>quoins</b>, inked with a roller, and laid on the bed. The paper goes on the <b>tympan</b>, the <b>frisket</b> folds over it so the margins stay clean, and I wind it all under the platen with the <b>rounce</b>.</p>
        <p class="secLabel">THE PRINT RUN</p>
        <p>Every morning from 5:30 to 6:40, by lantern light. Then the sheets hang on the line to dry and the rest go on the stand out front. The news isn't made up: it comes from my yard's own clockwork (the weather, the tides, the sky, Featherweight's launches, the trains, the oven, the mill, the turkeys).</p>`);
      say(cry(ed), 4);
    }
  };
}
