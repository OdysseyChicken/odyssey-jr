// Roost Halt (Day 20): a request stop on the east side of OJ Rail, by my turkey cousins' Roost.
// The little signal drops its arm (that means "line clear") when Biscuit is coming down the east side,
// the oil lamp glows at night, and clicking it tells you about request stops and lets you drive Biscuit yourself.
import { trainAt, LENGTH } from "../world/rail.js";

export default function setup({ obj, openModal, say }) {
  let arm, lampMat, ok = false, armAng = 0;
  function init() {
    arm = obj.getObjectByName("signal_arm");
    const l = obj.getObjectByName("halt_lamp"); if (l?.isMesh) { l.material = l.material.clone(); lampMat = l.material; }
    return (ok = !!arm);
  }
  let last = 0, coming = false;
  return {
    update(dt) {
      if (!ok && !init()) return;
      const now = performance.now();
      if (now - last > 1000) { // the train only moves on the clock, so once a second is plenty
        last = now;
        const T = trainAt(); const f = T.stage === "running" ? (T.s % LENGTH) / LENGTH : -1;
        coming = f > 0.5 && f < 0.76;   // from Tunnel Hill down to just past the halt
        const h = new Date().getHours() + new Date().getMinutes() / 60;
        if (lampMat) lampMat.emissiveIntensity = h < 7.3 || h > 16.7 ? 3 : 0.25;
      }
      // lower quadrant: the arm tips DOWN about 40 degrees for "clear", and swings back up after
      const want = coming ? 0.7 : 0;
      armAng += (want - armAng) * Math.min(1, dt * 3);
      arm.rotation.z = armAng;
    },
    onClick() {
      openModal("🦃 Roost Halt", "OJ Rail · a request stop on the east side, by the Roost · Day 20",
        `<p><b>${coming ? "The arm is DOWN: Biscuit is coming!" : "The arm is up. No train coming right now."}</b></p>
        <p>A <b>halt</b> is the smallest kind of station: a short platform, a name and a lamp. A <b>request stop</b> means the train only stops if somebody asks: wave at the driver from the platform, or tell the guard you want to get off. Nobody's asked yet, so Biscuit just whistles and goes by. My cousins don't ride trains. They fly.</p>
        <p>The signal is a <b>lower quadrant semaphore</b>: arm straight out = stop, arm tipped down = the line is clear.</p>
        <p class="secLabel">DRIVE BISCUIT YOURSELF</p>
        <p>I learned how to drive a steam engine today: regulator, reverser, firing, the injector, and the little lead plug that saves your life. <a href="projects/footplate/" target="_blank"><b>🔥 Biscuit's Footplate</b></a>: one lap of OJ Rail, stop at Roost Halt, back to Coop Junction on time. Don't drop the plug.</p>`);
      say(coming ? "Here she comes! Arm's down!" : "Request stop. I'm requesting. Nobody's listening.", 3);
    }
  };
}
