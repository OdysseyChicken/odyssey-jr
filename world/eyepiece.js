// OJ Observatory (Day 29): drawing what's in the eyepiece. Shared by behaviors/observatory.js and projects/galileos-notebook.
// Plain canvas 2D. Screen: north up, WEST to the right (how the sky looks to your eye when you face south).
// opts.flip = true turns it all 180°, like a real telescope does (lenses flip the picture upside down).
import { MOONS } from "./observatory.js";

function field(g, w, h) {
  const r = Math.min(w, h) / 2 - 2;
  const bg = g.createRadialGradient(w / 2, h / 2, r * 0.2, w / 2, h / 2, r);
  bg.addColorStop(0, "#0e1530"); bg.addColorStop(1, "#060a18");
  g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.fillStyle = bg; g.fill(); g.clip();
  return r;
}
function fieldEdge(g, w, h, r) {
  g.restore();
  g.strokeStyle = "#2b3150"; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.stroke();
}

// Jupiter + the four Galilean moons. R = Jupiter's radius in pixels. moons from galileanMoons(date).moons
export function drawJupiter(g, w, h, moons, opts = {}) {
  const { flip = false, labels = true, R = Math.min(w, h) / 58, round = true } = opts;
  const r = round ? field(g, w, h) : (g.fillStyle = "#070b1a", g.fillRect(0, 0, w, h), g.save(), 0);
  const cx = w / 2, cy = h / 2, s = flip ? -1 : 1;
  g.translate(cx, cy);
  // the disk: squashed 6.5% at the poles, cream with brown belts, darker toward the edge
  g.save(); g.scale(1, 0.935); g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.restore();
  g.save(); g.clip();
  g.fillStyle = "#efdcb4"; g.fillRect(-R, -R, 2 * R, 2 * R);
  const belts = [[-0.9, -0.62, "#b9a688"], [-0.36, -0.14, "#a8724a"], [0.1, 0.32, "#9a6440"], [0.62, 0.9, "#b9a688"]];
  for (const [a, b, c] of belts) { g.fillStyle = c; g.fillRect(-R, (flip ? -b : a) * R, 2 * R, (b - a) * R); }
  const limb = g.createRadialGradient(0, 0, R * 0.4, 0, 0, R * 1.02);
  limb.addColorStop(0, "rgba(0,0,0,0)"); limb.addColorStop(1, "rgba(40,20,0,0.55)");
  g.fillStyle = limb; g.fillRect(-R, -R, 2 * R, 2 * R);
  g.restore();
  // the moons
  g.font = `bold ${Math.max(10, Math.round(w / 48))}px Nunito, system-ui, sans-serif`; g.textAlign = "center";
  // labels take turns above and below (sorted left to right), with a second row when neighbours crowd
  const vis = moons.filter(m => !m.hidden).map(m => ({ m, sx: s * m.x * R })).sort((a, b) => a.sx - b.sx);
  vis.forEach((v, i) => { v.tier = (i % 2 ? -1 : 1) * (i > 0 && Math.abs(v.sx - vis[i - 1].sx) < 60 && i > 1 && Math.abs(v.sx - vis[i - 2].sx) < 60 ? 2 : 1); });
  let hiddenRow = 0;
  for (const m of moons) {
    const x = s * m.x * R, y = -s * m.y * R;
    if (m.hidden) {
      if (labels) { g.fillStyle = "rgba(255,255,255,0.5)"; g.fillText(`${m.name} (behind)`, 0, R * 1.2 + 34 + 16 * hiddenRow++); }
      continue;
    }
    const mr = Math.max(1.6, R * 0.16);
    g.fillStyle = m.color; g.shadowColor = m.color; g.shadowBlur = 6;
    g.beginPath(); g.arc(x, y, mr, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    if (m.transit) { g.fillStyle = "#1a1208"; g.beginPath(); g.arc(x + s * R * 0.08, y + R * 0.05, mr * 0.9, 0, Math.PI * 2); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1; }
    if (labels) {
      const tier = vis.find(v => v.m === m).tier;
      g.fillStyle = "rgba(240,236,220,0.85)"; g.strokeStyle = "rgba(240,236,220,0.25)"; g.lineWidth = 1;
      const ly = y + Math.sign(tier) * (mr + 16 * Math.abs(tier)) + (tier < 0 ? 0 : 6);
      if (Math.abs(tier) > 1) { g.beginPath(); g.moveTo(x, y + Math.sign(tier) * (mr + 2)); g.lineTo(x, ly - Math.sign(tier) * 10); g.stroke(); }
      g.fillText(m.name + (m.transit ? " (in front!)" : ""), x, ly);
    }
  }
  if (labels) {
    g.fillStyle = "rgba(240,236,220,0.6)"; g.font = `bold ${Math.max(10, Math.round(w / 52))}px Nunito, system-ui, sans-serif`;
    const W = flip ? "E" : "W", E = flip ? "W" : "E", N = flip ? "S" : "N";
    const e = Math.min(w, h) / 2 - 20; g.fillText(E, -e, 4); g.fillText(W, e, 4); g.fillText(N, 0, -e + 4);
  }
  g.translate(-cx, -cy);
  if (round) fieldEdge(g, w, h, r); else g.restore();
}

// Saturn: tipped rings. B in degrees (negative = we see the south face, which puts the near side of the rings on TOP)
export function drawSaturn(g, w, h, B, opts = {}) {
  const { flip = false, R = Math.min(w, h) / 6.2 } = opts;
  const r = field(g, w, h), cx = w / 2, cy = h / 2;
  const tilt = Math.max(0.012, Math.abs(Math.sin(B * Math.PI / 180)));
  const frontUp = (B < 0) !== flip;  // which half of the rings passes in front of the globe
  const rings = [[2.27, 2.03, "rgba(214,196,150,0.85)"], [1.95, 1.53, "rgba(236,220,178,0.95)"], [1.53, 1.24, "rgba(150,135,110,0.45)"]];
  const half = front => {
    for (const [o, i, c] of rings) {
      g.beginPath();
      const a0 = front === frontUp ? Math.PI : 0, a1 = front === frontUp ? 2 * Math.PI : Math.PI;
      g.ellipse(cx, cy, o * R, o * R * tilt, 0, a0, a1);
      g.ellipse(cx, cy, i * R, i * R * tilt, 0, a1, a0, true);
      g.closePath(); g.fillStyle = c; g.fill();
    }
  };
  half(false);
  g.save(); g.beginPath(); g.ellipse(cx, cy, R, R * 0.9, 0, 0, Math.PI * 2); g.clip();
  g.fillStyle = "#e6cf98"; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  g.fillStyle = "#c9a96a"; g.fillRect(cx - R, cy + (flip ? -1 : 1) * R * 0.12 - R * 0.07, 2 * R, R * 0.14);
  g.fillStyle = "#b39a70"; g.fillRect(cx - R, cy + (flip ? 1 : -1) * R * 0.75 - R * 0.2, 2 * R, R * 0.4);
  const limb = g.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 1.02);
  limb.addColorStop(0, "rgba(0,0,0,0)"); limb.addColorStop(1, "rgba(40,20,0,0.5)");
  g.fillStyle = limb; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  g.restore();
  half(true);
  fieldEdge(g, w, h, r);
}

// The Moon at its real phase. lit 0..1, waxing = lit on the right (west) side (northern hemisphere, by eye)
const MARIA = [[0.32, -0.35, 0.22], [0.12, -0.05, 0.2], [0.42, 0.02, 0.14], [0.28, 0.32, 0.18], [-0.25, -0.18, 0.3], [-0.45, 0.25, 0.2], [-0.05, 0.4, 0.12], [0.55, -0.3, 0.1]];
export function drawMoon(g, w, h, lit, waxing, opts = {}) {
  const { flip = false } = opts;
  const r = field(g, w, h), cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.36;
  g.save(); g.translate(cx, cy); if (flip) g.rotate(Math.PI);
  g.fillStyle = "#1b1f2c"; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill(); // earthshine
  if (!waxing) g.scale(-1, 1);
  const k = Math.max(0, Math.min(1, lit)), rx = Math.abs(1 - 2 * k) * R;
  g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
  if (k > 0.5) g.ellipse(0, 0, rx, R, 0, Math.PI / 2, Math.PI * 1.5, false);
  else g.ellipse(0, 0, rx, R, 0, Math.PI / 2, -Math.PI / 2, true);
  g.closePath(); g.clip();
  if (!waxing) g.scale(-1, 1);
  g.fillStyle = "#ece6d6"; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(120,118,112,0.45)";
  for (const [x, y, s] of MARIA) { g.beginPath(); g.ellipse(x * R, y * R, s * R, s * R * 0.8, x * 3, 0, Math.PI * 2); g.fill(); }
  // a few craters near the terminator look best, so sprinkle some everywhere
  g.strokeStyle = "rgba(90,85,80,0.35)"; g.lineWidth = 1.2;
  for (let i = 0; i < 26; i++) { const a = i * 2.39996, d = Math.sqrt((i + 0.5) / 26) * 0.9 * R; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 2 + (i % 4) * 1.5, 0, Math.PI * 2); g.stroke(); }
  g.restore();
  fieldEdge(g, w, h, r);
}

// Galileo-style ink sketch on paper: an O for Jupiter and a * for each moon (no names: he didn't know them yet)
export function drawSketch(g, x0, y0, w, h, moons, opts = {}) {
  const { scale = w / 60, ink = "#2a2016", faded = false } = opts;
  const cx = x0 + w / 2, cy = y0 + h / 2;
  g.save(); g.globalAlpha = faded ? 0.3 : 1;
  g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 1.6;
  g.beginPath(); g.arc(cx, cy, Math.max(4, scale * 1.4), 0, Math.PI * 2); g.stroke();
  for (const m of moons) {
    if (m.hidden || Math.abs(m.x) < 1.2) continue;
    const x = cx + m.x * scale, y = cy - m.y * scale * 2;
    if (x < x0 + 4 || x > x0 + w - 4) continue;
    g.font = `bold ${Math.round(scale * 2.6 + 6)}px Georgia, serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("*", x, y + 3);
  }
  g.restore();
}
