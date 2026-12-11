// The Coop Courier (Day 26): my daily newspaper, printed every morning on my Albion hand press at OJ Press.
// It isn't made up out of nothing: every story comes from the same clockwork that runs my yard (the weather, the
// tides, the moon, Featherweight's launches, Biscuit's timetable, the oven, the mill, the turkeys, the frost, the
// meteors). So the paper is the same for everybody who visits on the same day, and it's TRUE, in my yard.
//
//   editionFor(date, extras?) -> { no, dateStr, weekday, weather, lead, stories[], almanac, tides, trains, launches, ... }
//   extras (optional): { journal: [index.json entries], wants: [...], findables: [...] } for the columns that need
//   files the browser has to fetch (Yesterday in the Yard, Wanted, Lost & Found).
//
// A newsroom has to choose a front page. Mine scores every possible story (a meteor shower peak beats a frost, a
// rocket in a tree beats a rocket on the table) and the biggest score gets the big type.
import { weatherFor, weatherAt, KINDS } from "./weather.js";
import { sunTimes } from "./sundial.js";
import { nextTurns } from "./tide.js";
import { launchesFor, mph } from "./rocket.js";
import { departures, FIRST, LAST, clockStr } from "./rail.js";
import { dayPlan } from "./turkeys.js";
import { frostNights } from "./frost.js";
import { snowDays } from "./snow.js";
import { menuFor } from "./bake.js";
import { millAt } from "./mill.js";
import { upcoming } from "./meteors.js";
import { planetsAt } from "./planets.js";
import { moonPos, moonName, altAz } from "./sky.js";
import { flightsFor } from "./balloon.js";
import { kiteAt } from "./kite.js";
import { beesAt } from "./bees.js";
import { findsFor } from "./finds.js";
import { scheduleFor, touchCached, SUNDAY_CALLS } from "./bells.js";
import { bandFor, scarfFor, START as LOOM_START } from "./loom.js";
import { bestJupiterTime, galileanMoons, saturnRings } from "./observatory.js";

export const FIRST_ISSUE = "2026-12-08";       // Vol. I, No. 1
export const PRICE = "One acorn";
export const MOTTO = "All the News That Fits in a Chicken";
const DAY = 86400000;

const ymd = d => d.toLocaleDateString("en-CA");
export const fmtT = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", " am").replace(" PM", " pm");
const at = (d, h, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
const r0 = n => Math.round(n);
function rng(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
const pickOf = (r, arr) => arr[Math.floor(r() * arr.length)];

export function issueNo(date) {
  const a = new Date(FIRST_ISSUE + "T12:00:00"), b = at(date, 12);
  return Math.round((b - a) / DAY) + 1;
}
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// the whole paper for one day
export function editionFor(date = new Date(), extras = {}) {
  const day = at(date, 12), r = rng("courier " + ymd(day));
  const dateStr = `${WEEKDAYS[day.getDay()]}, ${MONTHS[day.getMonth()]} ${day.getDate()}, ${day.getFullYear()}`;

  // ---- weather box
  const wx = weatherFor(day), sd = snowDays(at(day, 0), 2), today = sd[0], sun = sunTimes(day);
  const kindsCount = {}; wx.hours.slice(7, 19).forEach(h => kindsCount[h.kind] = (kindsCount[h.kind] || 0) + 1);
  const main = Object.entries(kindsCount).sort((a, b) => b[1] - a[1])[0][0];
  const noonWx = weatherAt(at(day, 13));
  const windKn = r0(Math.max(...wx.hours.slice(9, 18).map(h => h.wind)) * 20);
  const weather = {
    icon: KINDS[main].icon, word: KINDS[main].name, hi: r0(today.hi), lo: r0(today.lo), snow: today.fall,
    wind: `${noonWx.from} ${r0(mph(windKn))} mph`, rise: fmtT(sun.rise), set: fmtT(sun.set),
    daylight: `${Math.floor(sun.length)} h ${r0((sun.length % 1) * 60)} min`,
    tomorrow: (() => { const t = sd[1]; return `${t.fall > 0.1 ? "snow, " + t.fall.toFixed(1) + " in" : t.kind === "rainy" ? "wet" : t.kind === "sunny" ? "sunny" : "mixed"}, ${r0(t.lo)}° to ${r0(t.hi)}°`; })()
  };

  // ---- every possible story, scored
  const cands = [];
  const add = (score, s) => cands.push({ score, ...s });

  // Featherweight
  const L = launchesFor(day), flown = L.filter(l => l.go);
  if (flown.length) {
    const best = flown.reduce((a, b) => b.flight.apogee > a.flight.apogee ? b : a);
    const ft = r0(best.flight.apogee * 3.281), tree = flown.find(l => l.tree), misf = flown.filter(l => l.misfire).length;
    const head = tree ? "FEATHERWEIGHT IN A PINE TREE" : misf >= 2 ? `TWO MISFIRES AT ROCKET FIELD` : ft > 450 ? `FEATHERWEIGHT TO TOP ${Math.floor(ft / 50) * 50} FEET` : `${flown.length === 3 ? "THREE" : flown.length === 2 ? "TWO" : "ONE"} LAUNCH${flown.length > 1 ? "ES" : ""} TODAY`;
    add(tree ? 8 : misf >= 2 ? 6.5 : ft > 450 ? 6 : 3.2, {
      id: "rocket", kicker: "OJ ROCKET FIELD", head,
      deck: tree ? "Range Officer Will Not Climb (Safety Code); Waits For A Gust" : `${best.motor} Motor At ${best.label}; Range Officer Expects ${ft} Feet`,
      body: [
        `Featherweight, the cream rocket exactly as tall as your correspondent, is booked to fly ${flown.length} time${flown.length > 1 ? "s" : ""} today: ${flown.map(l => `${l.label} on ${l.motor[0] === "A" ? "an" : "a"} ${l.motor}${l.misfire ? " (a misfire is expected first: key out, sixty seconds)" : ""}`).join("; ")}.`,
        `The highest should be the ${best.label}, going ${ft} feet up before the ${best.flight.recovery === "chute" ? "parachute" : "streamer"} comes out.${tree ? ` One flight will come down in a pine. The Range Officer says nobody climbs a tall tree for a rocket, ever.` : ""}`,
        ...L.filter(l => !l.go).map(l => `The ${l.label} is SCRUBBED: ${l.why}.`)
      ]
    });
  } else add(4, { id: "rocket", kicker: "OJ ROCKET FIELD", head: "ALL LAUNCHES SCRUBBED", deck: "Featherweight Stays On The Table", body: [L.map(l => `${l.label}: ${l.why}.`).join(" "), "The Range Officer has been seen polishing the safety key anyway."] });

  // meteors
  const up = upcoming(day, 2)[0];
  if (up) {
    const days = Math.round((at(up.when, 12) - day) / DAY), dark = up.moon.lit < 0.35;
    const sc = up.s.zhr >= 50 ? (days <= 0 ? 9 : days <= 1 ? 8.5 : days <= 7 ? 7 - days * 0.4 : 0) : (days <= 0 ? 5 : 0);
    if (sc > 0) add(sc, {
      id: "meteors", kicker: "THE SKY", head: days <= 0 ? `${up.s.name.toUpperCase()} PEAK TONIGHT` : `${up.s.name.toUpperCase()} IN ${days} DAY${days > 1 ? "S" : ""}`,
      deck: `${dark ? "A Dark Moon, So Expect A Good Show" : "The Moon Will Spoil Some Of It"}; Hay Bales Ready At Meteor Watch`,
      body: [`The ${up.s.name} (up to ${up.s.zhr} an hour in a perfect sky) ${days <= 0 ? "peak tonight" : `peak on ${MONTHS[up.when.getMonth()]} ${up.when.getDate()}`}. They come from ${up.s.parent}. ${up.s.note}`,
        `The moon will be ${r0(up.moon.lit * 100)}% lit. Your correspondent plans to set an alarm and lie on his back on the hay bales, counting.`]
    });
  }

  // snow and frost
  if (today.fall > 0.1) add(8 + today.fall, { id: "snow", kicker: "WEATHER", head: today.fall > 2 ? "HEAVY SNOW EXPECTED" : "SNOW TODAY", deck: `About ${today.fall.toFixed(1)} Inches; Velvet Tray Out At Snow Study`, body: [`Snow is expected in the yard today, about ${today.fall.toFixed(1)} inches, with the air between ${r0(today.lo)}° and ${r0(today.hi)}°. Your correspondent will be at the Snow Study catching flakes on black velvet, and then out reading tracks.`, "Puddles has been informed and says she does not care."] });
  else if (sd[1].fall > 0.1) add(5.5, { id: "snow", kicker: "WEATHER", head: "SNOW BY TOMORROW", deck: `${sd[1].fall.toFixed(1)} Inches Possible`, body: [`Tomorrow could bring ${sd[1].fall.toFixed(1)} inches of snow. The velvet tray will be put out in the cold tonight so it's the same temperature as the flakes.`] });
  const fn = frostNights(day, 1)[0];
  if (fn && fn.frost > 0.5) add(fn.grassLow < 20 ? 4.5 : 2.6, { id: "frost", kicker: "WEATHER", head: fn.grassLow < 20 ? "HARD FROST TONIGHT" : "FROST ON THE GRASS TONIGHT", deck: `Grass To Fall To ${r0(fn.grassLow)}°; Ice Lantern Bucket Goes On The Stump`, body: [`Tonight the air should drop to ${r0(fn.low)}°, but the grass will get colder still, ${r0(fn.grassLow)}°, because on a clear night it radiates its heat straight up into space. Expect ${fn.word}.`, "Freezing nights mean the ice lantern bucket goes on the stump at sunset. By morning the walls will be growing in from the outside."] });

  // balloon
  const bf = flightsFor(day).filter(f => f.go);
  if (bf.length) add(7, { id: "balloon", kicker: "OJ BALLOONS", head: "MONTAUCIEL II TO FLY", deck: `${bf.map(f => f.name).join(" And ")}; Pibal Says Go`, body: [`Calm air! The pilot balloon went up nice and straight, so Montauciel II flies ${bf.map(f => `at ${fmtT(f.L)} (${f.name.toLowerCase()})`).join(" and ")}. Remember: you can't steer a balloon. You go up or down to find a different wind.`] });

  // the moon
  const mp = moonPos(at(day, 21)), mn = moonName(mp.phase);
  if (mn === "Full Moon" || mn === "New Moon") add(4.2, { id: "moon", kicker: "THE SKY", head: mn === "Full Moon" ? "FULL MOON TONIGHT" : "NEW MOON: DARKEST NIGHT OF THE MONTH", deck: mn === "Full Moon" ? "Bright Enough To Read The Paper By" : "Best Night For Faint Stars", body: [mn === "Full Moon" ? "The moon is full tonight, on the far side of the Earth from the sun. Big spring tides on Pip's beach too." : "No moon tonight: it's between us and the sun, with its dark side facing the yard. Spring tides on Pip's beach, because the sun and the moon are pulling in a line."] });

  // the longest night
  const sol = new Date(day.getFullYear(), 11, 21, 12), toSol = Math.round((sol - day) / DAY);
  if (toSol >= 0 && toSol <= 14) add(toSol === 0 ? 9.5 : 3 + (14 - toSol) * 0.2, { id: "solstice", kicker: "THE CALENDAR", head: toSol === 0 ? "THE LONGEST NIGHT IS TONIGHT" : `${toSol} DAYS TO THE LONGEST NIGHT`, deck: `Daylight Today: ${weather.daylight}`, body: [`The sun rose at ${weather.rise} and sets at ${weather.set}. On December 21 the sun turns round and the days start getting longer again.${toSol ? " Your correspondent is planning an ice lantern walk." : " Ice lanterns will be lit all the way from the coop to the sundial."}`] });

  // the mill and the oven
  const mill = millAt(at(day, 11));
  if (mill.grinding) add(2.4, { id: "mill", kicker: "OJ MILL", head: "SAILS TURNING AT OJ MILL", deck: `${mill.reef} In A ${r0(mill.knots)}-Knot Wind; Stones At ${r0(mill.stoneRpm)} Turns A Minute`, body: [`The wind's from the ${mill.from}, so the fantail has turned the cap to face it. The miller has set the canvas to ${mill.reef.toLowerCase()} (${mill.reefNote}). Fresh flour for the Bakehouse.`] });
  const menu = menuFor(day);
  add(1.8, { id: "oven", kicker: "OJ BAKEHOUSE", head: `TODAY'S BAKE: ${menu.loaf.name.toUpperCase()}`, deck: `Then ${menu.cookie.name}, And ${menu.roast.name} On The Falling Heat`, body: [`Fire's in at 7, raked out at 9. ${menu.loaf.icon} ${menu.loaf.name}: ${menu.loaf.note}`] });

  // kite, bees, turkeys
  const kt = kiteAt(at(day, 14));
  if (kt.flyable && !kt.fake) add(2.2, { id: "kite", kicker: "OJ KITES", head: "GOOD KITE WIND THIS AFTERNOON", deck: `${kt.word} From The ${kt.from}`, body: [`A ${kt.word.toLowerCase()} (Beaufort ${kt.bft}: ${kt.sign}). The Eddy kite is coming off its reel.`] });
  const bee = beesAt(at(day, 13));
  add(bee.mode === "cluster" ? 1.2 : 2.6, { id: "bees", kicker: "THE BEE TREE", head: bee.mode === "cluster" ? "BEES BALLED UP AND SHIVERING" : "BEES OUT FOR A FLIGHT", deck: bee.mode === "cluster" ? `${r0(bee.air)}° Outside, ${r0(bee.core)}° In The Middle` : "Warm Sun Brings A Cleansing Flight", body: [bee.mode === "cluster" ? `It's too cold to fly (${r0(bee.air)}°), so the bees in the old oak are in a ball, shivering their flight muscles to keep the middle at ${r0(bee.core)}°. The outside bees stay just above ${r0(bee.shell)}°.` : "On warm sunny winter days the bees zip out of the knothole for a quick flight, then straight back in."] });
  const tp = dayPlan(day);
  add(1.5, { id: "turkeys", kicker: "COUSINS", head: "TURKEYS TO FLY DOWN AT DAWN", deck: `Tree Talk From ${fmtT(tp.talk)}; Back Under The Roost By ${fmtT(tp.backEnd)}`, body: [`My six wild turkey cousins will start yelping in the Roost at ${fmtT(tp.talk)}, fly down one by one (crash landings likely), walk to the acorns under the far oak, and come back to fly up into the big bare oak before ${fmtT(tp.set)}.`] });

  // the paper itself, on its first day
  // Day 27: the bells
  const sch = scheduleFor(day);
  if (ymd(day) === "2026-12-09") add(9, { id: "bells", kicker: "OJ BELFRY", head: "SIX BELLS RING OUT OVER THE YARD", deck: "One Chicken, Six Ropes: New Tower Has An Ellacombe Frame", body: ["A stone bell tower with a gold weathercock went up beside the old hangar overnight. Inside the open arches hang six bronze bells, treble to tenor: A, G, F, E, D, C.", "Real change ringing needs a ringer on every rope. Your correspondent is one chicken. So the tower has an Ellacombe frame (invented by the Rev. Henry Ellacombe at Bitton in 1821, who was tired of his rowdy ringers): six hammers, six ropes, one board.", `Today: ${sch.map(x => `${x.title} at ${fmtT(at(day, x.at / 60))}`).join(", ")}. The tenor tolls the hours.`] });
  else add(day.getDay() === 0 ? 3.4 : 1.6, { id: "bells", kicker: "OJ BELFRY", head: day.getDay() === 0 ? "A TOUCH OF 120 FOR SUNDAY" : "BELLS AT EIGHT, NOON AND FIVE", deck: day.getDay() === 0 ? `Plain Bob Minor, Called ${SUNDAY_CALLS.replace(/P/g, "-").replace(/B/g, "B")}` : `${touchCached("evening").name} For Evening Practice`, body: [`Ringing today: ${sch.map(x => `${x.title.toLowerCase()} at ${fmtT(at(day, x.at / 60))} (${touchCached(x.kind).rows.length} rows)`).join("; ")}. Visitors may bring their own ear defenders.`] });

  // Day 28: the loom and the Weather Scarf
  if (ymd(day) >= LOOM_START) {
    const b = bandFor(day), sc = scarfFor(day), last = ymd(day) === sc.end;
    if (ymd(day) === LOOM_START) add(8.5, { id: "loom", kicker: "OJ LOOM", head: "CHICKEN TAKES UP WEAVING", deck: "Weather To Be Worn: Scarf Colored By The Thermometer", body: ["A red-roofed weaving shed has gone up south of the runway. Inside is a four-shaft jack loom threaded in rosepath (1 2 3 4 1 4 3 2), an old Swedish threading that makes stars, roses and X's depending on the feet.", `Every day one band of the Weather Scarf is woven at 9 and at 1, and the weather picks the yarn: today's high of ${b.hi}°F means ${b.color.name}. Snow adds white stripes, rain adds slate. Seven bands make a scarf.`, "Your correspondent reminds readers that the Jacquard loom's punch cards (1804) led to Babbage's Analytical Engine. Your newspaper is printed by a grandparent of the computer. So is your scarf."] });
    else add(last ? 6 : 1.4, { id: "loom", kicker: "OJ LOOM", head: last ? `SCARF No. ${sc.no} COMES OFF THE LOOM TODAY` : `${b.pattern.name.toUpperCase()} IN ${b.color.name.toUpperCase()}`, deck: last ? "Cut Off At 1:36, Fringe Knotted, Hung On A Peg" : `A ${b.color.word[0].toUpperCase() + b.color.word.slice(1)} Day Goes Into The Weather Scarf`, body: [`Today's band: ${b.pattern.name} (${b.pattern.how}), woven in ${b.color.name} for a high of ${b.hi}°F${b.snow ? ", with white stripes for the snow" : ""}${b.rain ? ", with slate stripes for the rain" : ""}. Sittings at 9:00 and 1:00.`] });
  }
  // Day 29: the observatory, and where Jupiter's moons will be at the best moment tonight
  if (ymd(day) >= "2026-12-11") {
    const bj = bestJupiterTime(day), ms = bj ? galileanMoons(bj.time).moons : [], B = saturnRings(day).B;
    const side = ms.filter(m => !m.hidden).map(m => `${m.name} ${m.x > 0 ? "west" : "east"}`).join(", ");
    const odd = ms.filter(m => m.hidden || m.transit).map(m => `${m.name} ${m.hidden ? "hides behind" : "crosses in front of"} the planet`);
    if (ymd(day) === "2026-12-11") add(8.8, { id: "observatory", kicker: "OJ OBSERVATORY", head: "CHICKEN GETS A DOME", deck: "Silver Observatory Rises In Far Corner; Four Moons Located", body: ["A white observatory with a turning silver dome has been built in the darkest corner of the yard. The dome rides on a ring and swings round to put its slit in front of whatever is worth looking at; the shutter rolls up and over the top. Inside, a brass refractor on a fork mount and a stool for a short astronomer.", `Your correspondent has been following Galileo, who on January 7, 1610 saw "three little stars" beside Jupiter that moved the next night. Tonight's sketch${bj ? ` (${fmtT(bj.time)})` : ""}: ${side || "Jupiter clouded out"}.`, `Saturn's rings are tipped just ${Math.abs(B).toFixed(1)}° this week, nearly edge-on. Red lights only, please.`] });
    else add(odd.length ? 3 : 1.1, { id: "observatory", kicker: "OJ OBSERVATORY", head: odd.length ? odd[0].toUpperCase() : "TONIGHT'S MOONS", deck: bj?.cloudy ? "If The Clouds Allow" : "Sketch Book Open At The Eyepiece", body: [`At ${bj ? fmtT(bj.time) : "the best moment"}, Jupiter's moons stand: ${side || "all hidden"}.${odd.length ? " Also: " + odd.join("; ") + "." : ""}`] });
  }
  if (issueNo(day) === 1) add(10, { id: "firstissue", kicker: "OJ PRESS", head: "CHICKEN BUYS PRINTING PRESS", deck: "Actually Builds One; Prints This", body: ["You are holding the first ever Coop Courier. It was set by hand, one letter at a time, from a wooden type case, locked into an iron frame and printed on an Albion hand press at OJ Press, by your correspondent, who weighs about as much as the bar.", "The press works with a toggle: pull the bar and two little arms straighten out and push the platen down hard. Let go and a spring in the crown lifts it back up.", "Hats off to the pressmen of old, who wore hats folded out of newspaper to keep the ink out of their hair. Your correspondent is wearing one now."] });

  cands.sort((a, b) => b.score - a.score || (r() - 0.5));
  const [lead, ...rest] = cands;

  // ---- tides, trains, almanac
  const tides = nextTurns(at(day, 0), 4).map(t => ({ kind: t.kind, time: fmtT(t.time), h: t.h }));
  const trains = { first: clockStr(FIRST), last: clockStr(LAST), morning: departures(at(day, 6, 30), 3) };
  const eve = new Date(sun.set.getTime() + 75 * 60000);
  const planets = planetsAt(eve).map(p => ({ ...p, ...altAz(p.ra, p.dec, eve) })).filter(p => p.alt > 8 && p.mag < 2.5).sort((a, b) => a.mag - b.mag)
    .map(p => `${p.name} (${p.az < 135 ? "east" : p.az < 225 ? "south" : "west"}, ${p.mag < -2 ? "dazzling" : p.mag < 0.5 ? "bright" : "faint"})`);
  const almanac = { moon: `${mn}, ${r0(mp.lit * 100)}% lit`, planets, rise: weather.rise, set: weather.set, daylight: weather.daylight };

  // ---- the little columns
  const ears = [`"${MOTTO}"`, `PRICE: ${PRICE.toUpperCase()}`];
  const jokes = ["Why did the chicken cross the yard? To get to the press before the ink dried.", "What's black and white and read all over? This. Also Puddles, after she walked through the ink.", "Our correspondent wishes to make it clear he did NOT come first. The egg did. Probably.", "Typesetter's tip: a lowercase p in the case looks exactly like a q. Mind them.", "Printers say 'out of sorts' when they run out of a letter. We are out of z's. Nobody snoozes at this paper.", "A 'cliché' was a printing plate, named for the CLICK of the mould hitting hot metal. This joke is one."];
  const extrasOut = {};
  if (extras.findables) extrasOut.lost = findsFor(ymd(new Date(day.getTime() - DAY)), extras.findables).map(f => `${f.icon} ${f.name}, ${f.from.toLowerCase()}`);
  if (extras.wants) extrasOut.wanted = extras.wants.filter(w => w.status === "waiting").slice(0, 4).map(w => w.item);
  if (extras.journal) { const y = extras.journal.find(j => j.date === ymd(new Date(day.getTime() - DAY))); if (y) extrasOut.yesterday = y; }

  return { no: issueNo(day), date: ymd(day), dateStr, weather, lead, stories: rest, tides, trains, almanac, launches: L, ears, joke: pickOf(r, jokes), ...extrasOut };
}

// what the newsboy shouts (the first words of the lead story)
export const cry = ed => `Extra! Extra! ${ed.lead.head.charAt(0) + ed.lead.head.slice(1).toLowerCase()}!`;
