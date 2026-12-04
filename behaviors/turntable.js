// OJ Turntable (Day 22): the deck follows world/shed.js at night and in the early morning (Biscuit turns herself on it
// with her vacuum hose). In the daytime the table's empty, and anybody can push it round by its Armstrong bars:
// click it and it walks half a turn (it's balanced on the middle pivot, so even a chicken could push it).
import { shedAt, T } from "../world/shed.js";

export default function setup({ obj, say, sim }) {
  let deck, hose, ok = false, first = true, yaw = 0, push = null, last = 0;
  const init = () => { deck = obj.getObjectByName("deck"); hose = obj.getObjectByName("tt_hose"); return (ok = !!deck); };
  return {
    update(dt) {
      if (!ok && !init()) return;
      const S = shedAt();
      if (first) { first = false; if (S) yaw = S.deck; }
      if (S) {
        push = null;
        if (S.phase === "turning") yaw = S.deck + Math.round((yaw - S.deck) / Math.PI) * Math.PI;
        else { // ease round to line up (the deck is the same both ways round, so 180° away counts as lined up)
          let d = Math.atan2(Math.sin(S.deck - yaw), Math.cos(S.deck - yaw)); if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI;
          yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 0.035);
        }
      }
      else {
        // daytime: a push from a visitor (or from me, when I go and walk it round) eases it round half a turn
        if (!push && sim.act === "shed" && Math.random() < dt * 0.02) push = { from: yaw, t: 0 };
        if (push) { push.t += dt / 14; const f = Math.min(1, push.t); yaw = push.from + Math.PI * f * f * (3 - 2 * f); if (f >= 1) push = null; }
      }
      deck.rotation.y = yaw - obj.rotation.y;
      if (hose) hose.scale.setScalar(S?.phase === "turning" || S?.phase?.startsWith("hose") ? 1.25 : 1); // hose off the hook and plugged in
      last += dt;
    },
    onClick() {
      const S = shedAt();
      if (!S) {
        if (push) { say("Still going round! Lean, walk, lean, walk…", 3); return; }
        push = { from: yaw, t: 0 };
        say(["Heave! An ARMSTRONG turntable: you're the motor. Half a turn coming up.", "Lean on the bar and walk. It's balanced, so even I can do it.", "Round she goes! (Empty. Biscuit's at work.)"][Math.floor(Math.random() * 3)], 4);
        return;
      }
      if (S.phase === "turning") say("She's turning herself! Her vacuum ejector sucks on the table's little motor through that hose.", 5);
      else if (S.asleep) say(S.raising ? "Shh. The steam raiser is waking her fire up. Doors open at 6:20." : "Biscuit's asleep in her shed. The table waits for 6:20 am.", 4);
      else say(`Biscuit's ${S.phase}. Stand clear of the pit!`, 3);
    }
  };
}
export const where = T;
