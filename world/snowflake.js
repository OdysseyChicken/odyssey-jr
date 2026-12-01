// Snow crystal drawings (Day 19). drawCrystal(ctx, x, y, r, habitId, seed) paints one crystal the way it would look on
// black velvet under my magnifier. Every arm gets the SAME branches, because all six arms grew in the same air at the
// same time (that's why snowflakes are symmetric; no two are alike because no two fall through exactly the same air).
function rng(seed) { let h = (seed * 2654435761) >>> 0 || 1; return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; }; }

export function drawCrystal(g, x, y, r, habit = "stellar", seed = 1, opts = {}) {
  const R = rng(seed), ice = opts.ice ?? "rgba(235,246,255,0.95)", edge = opts.edge ?? "rgba(150,200,255,0.9)";
  g.save(); g.translate(x, y); g.rotate(R() * Math.PI / 3);
  g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = ice; g.fillStyle = ice;
  const hex = (s, fill, w) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g[i ? "lineTo" : "moveTo"](Math.cos(a) * s, Math.sin(a) * s); } g.closePath(); if (fill) g.fill(); if (w) { g.lineWidth = w; g.stroke(); } };
  const arms = fn => { for (let k = 0; k < 6; k++) { g.save(); g.rotate(k * Math.PI / 3); fn(); g.restore(); } };
  const glow = () => { g.shadowColor = edge; g.shadowBlur = r * 0.06; };

  if (habit === "plate") {
    glow(); g.globalAlpha = 0.55; hex(r * 0.8, true); g.globalAlpha = 1; g.strokeStyle = edge; hex(r * 0.8, false, r * 0.03); hex(r * 0.45, false, r * 0.015);
  } else if (habit === "sector" || habit === "plate2") {
    const s = habit === "plate2" ? 0.5 : 0.85, notch = R() * 0.3 + 0.2;
    glow(); g.globalAlpha = 0.5; hex(r * s * 0.9, true); g.globalAlpha = 1;
    arms(() => { // ridges to each corner, with little notches along the edge
      g.strokeStyle = edge; g.lineWidth = r * 0.025; g.beginPath(); g.moveTo(0, 0); g.lineTo(r * s, 0); g.stroke();
      g.lineWidth = r * 0.012; g.beginPath(); g.moveTo(r * s * notch, 0); g.lineTo(r * s * (notch + 0.15), r * s * 0.15); g.moveTo(r * s * notch, 0); g.lineTo(r * s * (notch + 0.15), -r * s * 0.15); g.stroke();
      if (habit === "plate2") { g.strokeStyle = ice; g.lineWidth = r * 0.08; g.beginPath(); g.moveTo(r * s, 0); g.lineTo(r * 0.85, 0); g.stroke(); g.save(); g.translate(r * 0.88, 0); hex(r * 0.09, true); g.restore(); }
    });
    hex(r * s * 0.3, false, r * 0.015);
  } else if (habit === "stellar" || habit === "fern") {
    const fern = habit === "fern", n = fern ? 9 + Math.floor(R() * 4) : 3 + Math.floor(R() * 3);
    const br = []; for (let i = 0; i < n; i++) br.push({ at: 0.2 + (i + R() * 0.6) / n * 0.72, len: (0.12 + R() * 0.25) * (fern ? 0.8 : 1) * (1 - i / n * 0.5), plate: R() < 0.35 });
    glow(); hex(r * 0.16, true);
    arms(() => {
      g.lineWidth = r * (fern ? 0.04 : 0.06); g.beginPath(); g.moveTo(0, 0); g.lineTo(r * 0.98, 0); g.stroke();
      for (const b of br) {
        const bx = r * b.at, L = r * b.len;
        for (const s of [1, -1]) {
          g.lineWidth = r * (fern ? 0.022 : 0.035);
          const ex = bx + Math.cos(Math.PI / 3) * L, ey = s * Math.sin(Math.PI / 3) * L;
          g.beginPath(); g.moveTo(bx, 0); g.lineTo(ex, ey); g.stroke();
          if (fern) for (let j = 1; j < 4; j++) { // branches on the branches
            const f = j / 4, px = bx + (ex - bx) * f, py = ey * f, l2 = L * 0.25 * (1 - f * 0.5);
            g.lineWidth = r * 0.012; g.beginPath(); g.moveTo(px, py); g.lineTo(px + l2, py); g.stroke();
          } else if (b.plate) { g.save(); g.translate(ex, ey); g.rotate(s * Math.PI / 3); hex(r * 0.035, true); g.restore(); }
        }
      }
      if (!fern) { g.save(); g.translate(r * 0.98, 0); hex(r * 0.05, true); g.restore(); }
    });
  } else if (habit === "needle") {
    glow();
    const n = 3 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      g.save(); g.rotate(R() * Math.PI); g.translate((R() - 0.5) * r * 0.6, (R() - 0.5) * r * 0.6);
      const L = r * (0.6 + R() * 0.5), w = r * 0.045;
      g.beginPath(); g.moveTo(-L, 0); g.lineTo(-L + w * 2, -w); g.lineTo(L - w * 2, -w); g.lineTo(L, 0); g.lineTo(L - w * 2, w); g.lineTo(-L + w * 2, w); g.closePath(); g.fill();
      g.strokeStyle = edge; g.lineWidth = r * 0.008; g.beginPath(); g.moveTo(-L + w * 2, 0); g.lineTo(L - w * 2, 0); g.stroke();
      g.restore();
    }
  } else { // columns and bullet rosettes
    glow();
    const n = 3 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      g.save(); g.rotate(i * Math.PI * 2 / n + R() * 0.3);
      const L = r * (0.55 + R() * 0.3), w = r * 0.14;
      g.globalAlpha = 0.85; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.25, -w); g.lineTo(L, -w); g.lineTo(L, w); g.lineTo(L * 0.25, w); g.closePath(); g.fill();
      g.globalAlpha = 1; g.strokeStyle = edge; g.lineWidth = r * 0.012; g.beginPath(); g.moveTo(L * 0.25, 0); g.lineTo(L, 0); g.moveTo(L * 0.92, -w); g.lineTo(L * 0.92, w); g.stroke();
      g.restore();
    }
  }
  g.restore();
}
