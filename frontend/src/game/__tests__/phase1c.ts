/* Phase 1A Session C headless checks (MetaStore economy; no React).
 * Run: npx tsx src/game/__tests__/phase1c.ts
 */
(globalThis as any).__DEV__ = false;
import { CAREER_MATCH_IDS, STAGE_NAMES, careerMatch } from "../meta/economyConfig";
import { nextGoal } from "../meta/goals";
import { MetaStore } from "../meta/metaStore";
import { shareText, trophiesWon } from "../meta/trophies";
import { SheetCache } from "../render/sheetCache";
import { buildSetup, careerSetup, quickPlaySetup } from "../meta/matchSetup";
import { LESSON_IDS, TutorialRun, showMatch1Prompt, showTutorialCard, tutorialEvents } from "../meta/tutorial";
import { analytics } from "../services/analytics";
analytics.init(true); // app start with Usage data on

let pass = 0;
let fail = 0;
function ok(c: boolean, msg: string) {
  if (c) pass++;
  else {
    fail++;
    console.log("FAIL:", msg);
  }
}
const eq = (a: unknown, b: unknown, msg: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);

const T0 = new Date(2026, 5, 14, 12, 0, 0).getTime();
const DAY = 86400000;
let seq = 0;
async function fresh() {
  const mem = new Map<string, string>();
  const s = new MetaStore({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) }, () => 0.5);
  await s.load(T0);
  return { s, mem };
}
const career = (s: MetaStore, n: number, won: boolean, id = `m${++seq}`) =>
  s.completeMatch({ matchId: id, kind: "career", won, careerMatchId: CAREER_MATCH_IDS[n - 1], partnerId: s.doc.activePartnerId, court: careerMatch(CAREER_MATCH_IDS[n - 1]).court ?? undefined }, T0);

async function commit4() {
  // Clean path to Match 3: 775 Coins / 85 Fans; Anli 36 Growth / 6 Chemistry (Session D 7.2).
  const { s, mem } = await fresh();
  ok(s.doc.coins === 300 && s.doc.fans === 0, "fresh: 300 Coins, 0 Fans");
  const o1 = career(s, 1, true);
  eq(o1.lines, ["+100 Coins", "+20 Fans", "Anli +12 Growth · +2 Chemistry"], "Match 1 first-clear win lines");
  ok(s.doc.career.nextMatchId === CAREER_MATCH_IDS[1], "win unlocks Match 2");
  const o2 = career(s, 2, true);
  eq(o2.events, ["You met Upsi"], "Match 2 win: You met Upsi");
  ok(s.doc.partners.upsi?.discovered && !s.doc.partners.upsi.signable, "Upsi discovered, not signable");
  eq(nextGoal(s.doc), "Next: Community Cup Final", "next goal after Match 2");
  const o3 = career(s, 3, true);
  eq(o3.lines, ["+100 Coins", "+20 Fans", "+100 Coins · Rival defeated", "+25 Fans · Rival defeated", "+75 Coins · Milestone I", "Anli +12 Growth · +2 Chemistry"], "Match 3 lines");
  eq(o3.events, ["Milestone I reached", "Upsi can now be signed"], "Match 3 events");
  ok(s.doc.coins === 775 && s.doc.fans === 85, `clean path: 775 Coins / 85 Fans (got ${s.doc.coins}/${s.doc.fans})`);
  ok(s.doc.partners.anli.growth === 36 && s.chemistry("anli") === 6, "Anli 36 Growth / 6 Chemistry");
  ok(s.doc.partners.upsi.signable, "Upsi signable after Match 3");
  eq(nextGoal(s.doc), "Sign Upsi in Team", "next goal: Sign Upsi");

  // Replay of a cleared match: replay rates only, no rival / milestone / fans.
  const c0 = s.doc.coins, f0 = s.doc.fans;
  const r3 = career(s, 3, true);
  eq(r3.lines, ["+40 Coins", "Anli +12 Growth · +2 Chemistry"], "Match 3 replay win lines");
  ok(s.doc.coins === c0 + 40 && s.doc.fans === f0 && r3.events.length === 0, "replay win: +40 Coins, 0 Fans, no events");
  const r2 = career(s, 2, false);
  eq(r2.lines, ["+14 Coins", "Anli +3 Growth · +0.5 Chemistry"], "replay loss lines");
  ok(s.doc.career.nextMatchId === CAREER_MATCH_IDS[3], "replays do not move the next match");

  // First-clear loss: +35 Coins, no Fans, retry the same match.
  const f1 = s.doc.fans;
  const l4 = career(s, 4, false);
  eq(l4.lines, ["+35 Coins", "Anli +3 Growth · +0.5 Chemistry"], "Match 4 first-clear loss lines");
  ok(s.doc.fans === f1 && s.doc.career.nextMatchId === CAREER_MATCH_IDS[3], "loss: no Fan change, same match stays open");
  career(s, 4, true);
  const o5 = career(s, 5, true);
  eq(o5.events, ["Matz is watching you"], "Match 5: Matz discovered");
  ok(s.doc.partners.matz?.discovered && !s.doc.partners.matz.signable && s.doc.career.nextMatchId === CAREER_MATCH_IDS[5], "after Match 5: Matz discovered (not signable), Match 6 next");
  {
    // Release 10: clean path through Match 6 → Matz signable at 1000 Coins.
    const { s: m } = await fresh();
    for (let n = 1; n <= 5; n++) career(m, n, true);
    const o6 = career(m, 6, true);
    eq(o6.moments.map((x) => (x.kind === "court" ? `court:${x.court}` : x.kind === "stage" ? `stage:${x.stageKey}` : x.kind === "partner" ? `partner:${x.partnerId}:${x.flag}` : x.kind)), ["stage:local", "court:nashik", "partner:matz:signable"], "Match 6 win: Mumbai Local Series won → Nashik court → Matz signable");
    ok(m.doc.coins === 1325 && m.doc.partners.matz.signable && !m.doc.partners.matz.signed, `clean path after Match 6: 1325 Coins, Matz signable (got ${m.doc.coins})`);
    eq(nextGoal(m.doc), "Sign Matz in Team", "next goal: Sign Matz");
    ok(m.signPartner("matz", T0) && m.doc.coins === 325 && m.doc.partners.matz.signed, "sign Matz for 1000 Coins: 1325 → 325");
    const s5 = buildSetup({ mode: "career", careerId: CAREER_MATCH_IDS[4] }, 1, m.doc);
    ok(s5.config.far.players[0].name === "Vikram" && s5.rivalLooks[0] === "rival_man1_juh", "Matz signed → Match 5 uses Vikram / rival_man1_juh");
    ok(m.setActivePartner("matz") && buildSetup({ mode: "career", careerId: CAREER_MATCH_IDS[6] }, 1, m.doc).config.near.players[1].name === "Matz", "Matz plays as the Career partner");
  }

  // Same matchId twice → nothing twice; quitting (no completeMatch) → nothing.
  const c1 = s.doc.coins;
  career(s, 1, true, "dup");
  const again = career(s, 1, true, "dup");
  ok(!again.applied && again.lines.length === 0 && s.doc.coins === c1 + 40, "repeated matchId grants once");
  await s.flush();
  const reload = new MetaStore({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) });
  await reload.load(T0);
  ok(!reload.completeMatch({ matchId: "dup", kind: "career", won: true, careerMatchId: CAREER_MATCH_IDS[0] }, T0).applied && reload.doc.coins === s.doc.coins, "idempotent across app restart (result screen kill)");

  // Quick Play: 40 / 20 Coins only.
  const qc = s.doc.coins, qf = s.doc.fans, qg = s.doc.partners.anli.growth;
  eq(s.completeMatch({ matchId: "q1", kind: "quick", won: true }, T0).lines, ["+40 Coins"], "Quick Play win");
  eq(s.completeMatch({ matchId: "q2", kind: "quick", won: false }, T0).lines, ["+20 Coins"], "Quick Play loss");
  ok(s.doc.coins === qc + 60 && s.doc.fans === qf && s.doc.partners.anli.growth === qg, "Quick Play pays Coins only");
  {
    // Release 10: first 7 Quick Play matches a day pay Coins; the 8th pays 0; a new day resets.
    const { s: q, mem: qm } = await fresh();
    const c0 = q.doc.coins;
    let paid = 0;
    for (let i = 0; i < 7; i++) paid += q.completeMatch({ matchId: `qc${i}`, kind: "quick", won: i % 2 === 0 }, T0).coins ? 1 : 0;
    ok(paid === 7 && q.doc.coins === c0 + 4 * 40 + 3 * 20 && q.quickPaidLeft(T0) === 0, "Quick Play: first 7 matches of the day pay Coins");
    const eighth = q.completeMatch({ matchId: "qc8", kind: "quick", won: true }, T0);
    ok(eighth.capped === true && !eighth.coins && eighth.lines.join() === "Coins used today — play for fun" && q.doc.coins === c0 + 220, "8th Quick Play pays 0 with \"Coins used today\"");
    ok(q.quickPaidLeft(T0 - DAY) === 0, "clock moved back: Quick Play cap holds");
    eq(q.completeMatch({ matchId: "qd1", kind: "quick", won: true }, T0 + DAY).lines, ["+40 Coins"], "new day resets the Quick Play cap");
    ok(q.quickPaidLeft(T0 + DAY) === 6 && q.doc.daily.quick === 1, "6 paid matches left on the new day");
    // Old save without daily.quick loads as 0.
    await q.flush();
    const old = JSON.parse(qm.get("pb.meta")!);
    delete old.daily.quick;
    qm.set("pb.meta", JSON.stringify(old));
    const reload = new MetaStore({ getItem: async (k) => qm.get(k) ?? null, setItem: async (k, v) => void qm.set(k, v) });
    await reload.load(T0 + DAY);
    ok(reload.doc.daily.quick === 0 && reload.quickPaidLeft(T0 + DAY) === 7, "old save without daily.quick loads as 0");
  }

  // Every match config keeps engine chemistry unset (1.0) and stats unset.
  for (const p of [{ mode: "career", careerId: CAREER_MATCH_IDS[4] }, { mode: "quick", difficulty: "PRO" }, { mode: "quick", difficulty: "ROOKIE", singles: "1" }, { mode: "training" }, { mode: "scrimmage" }]) {
    const cfg = buildSetup(p, 1, s.doc).config;
    ok([...cfg.near.players, ...cfg.far.players].every((pl: any) => pl.chemistry === undefined && pl.stats === undefined), `${p.mode}: engine chemistry / stats unset`);
  }
  // Growth (7.1, replaces the 100 cap): running total, capped 300 in the
  // Community Cup; Chemistry gains halved at 50+.
  const { s: c } = await fresh();
  (c.doc as any).partners.anli.growth = 296;
  (c.doc as any).chemistryHalves["player+anli"] = 100; // 50.0
  (c.doc as any).chemistryPeakHalves["player+anli"] = 100;
  c.completeMatch({ matchId: "cap", kind: "career", won: true, careerMatchId: CAREER_MATCH_IDS[0], partnerId: "anli" }, T0);
  ok(c.doc.partners.anli.growth === 300 && c.doc.chemistryHalves["player+anli"] === 102 && c.chemistry("anli") === 51, "growth stops at 300 (Community Cup); chemistry +2 halved to +1 at 50+");
}

async function commit5() {
  const { s } = await fresh();
  // Upsi not signable before Match 3.
  for (let n = 1; n <= 2; n++) career(s, n, true);
  (s.doc as any).coins = 5000;
  ok(!s.signPartner("upsi", T0) && !s.doc.partners.upsi.signed, "Upsi not signable before winning Match 3");
  (s.doc as any).coins = 500;
  career(s, 3, true); // 500 + 275 = 775
  ok(s.doc.coins === 775, "775 before signing");
  ok(s.signPartner("upsi", T0) && s.doc.coins === 25 && s.doc.partners.upsi.signed, "sign Upsi: 775 → 25");
  ok(!s.signPartner("upsi", T0) && s.doc.coins === 25 && s.doc.ledger.filter((e) => e.rewardId === "sign:upsi").length === 1, "750 spent exactly once");
  ok(s.doc.activePartnerId === "anli", "signing does not change the active partner by itself");
  ok(!s.signPartner("matz", T0), "Matz not signable in 1A");
  {
    const { s: poor } = await fresh();
    for (let n = 1; n <= 3; n++) career(poor, n, true);
    (poor.doc as any).coins = 749;
    ok(!poor.signPartner("upsi", T0) && poor.doc.coins === 749 && !poor.doc.partners.upsi.signed, "short of 750 → no change");
  }

  // Substitution with Upsi benched, then active.
  const far = (p: object) => buildSetup({ mode: "career", careerId: CAREER_MATCH_IDS[1], ...p }, 1, s.doc).config.far.players;
  ok(far({})[0].name === "Kiran" && far({})[0].personality === "KITCHEN" && far({})[0].profileId === "ROOKIE", "Upsi benched: Kiran plays her slot (same level / personality)");
  ok(s.setActivePartner("upsi") && s.doc.activePartnerId === "upsi", "SET ACTIVE → Upsi");
  const cfg2 = buildSetup({ mode: "career", careerId: CAREER_MATCH_IDS[1] }, 1, s.doc).config;
  ok(cfg2.far.players[0].name === "Kiran" && cfg2.near.players[1].name === "Upsi" && cfg2.near.players[1].personality === "KITCHEN", "Upsi active: on my side, Kiran on theirs");
  ok(!s.setActivePartner("upsi") && s.setActivePartner("anli") && s.doc.activePartnerId === "anli", "exactly one active partner");
  {
    const { s: f } = await fresh();
    ok(buildSetup({ mode: "career", careerId: CAREER_MATCH_IDS[1] }, 1, f.doc).config.far.players[0].name === "Upsi", "unsigned: Upsi plays her own slot");
  }

  // Training / Scrimmage with Upsi while Anli stays active.
  ok(s.setTrainingPartner("upsi") && s.doc.activePartnerId === "anli", "training partner Upsi, Anli still active");
  const tr = (kind: "training" | "scrimmage", at = T0, won = true) => s.completeMatch({ matchId: `${kind}${++seq}`, kind, won, partnerId: s.doc.trainingPartnerId }, at);
  const c0 = s.doc.coins, f0 = s.doc.fans, ag = s.doc.partners.anli.growth;
  eq(tr("training").lines, ["Upsi +15 Growth · +2 Chemistry"], "Training win grants +15 / +2 to the training partner");
  ok(s.doc.partners.upsi.growth === 15 && s.chemistry("upsi") === 2, "Upsi 15 / 2");
  eq(tr("scrimmage").lines, ["Upsi +10 Growth · +1 Chemistry"], "Scrimmage +10 / +1");
  eq(tr("training", T0, false).lines, ["Upsi +4 Growth · +0.5 Chemistry"], "Training loss +4 / +0.5");
  eq(s.dailyUsage(T0), { training: 2, scrimmage: 1 }, "counts used");
  const capped = tr("training");
  ok(capped.capped === true && capped.lines.join() === "Progress used today — play for fun" && s.doc.partners.upsi.growth === 29, "after cap: plays, grants nothing");
  eq(tr("scrimmage", T0, false).lines, ["Upsi +2 Growth · +0.5 Chemistry"], "Scrimmage loss +2 / +0.5");
  tr("scrimmage");
  ok(tr("scrimmage").capped === true && s.doc.partners.upsi.growth === 41, "scrimmage cap 3");
  ok(s.doc.coins === c0 && s.doc.fans === f0 && s.doc.partners.anli.growth === ag, "Training/Scrimmage never pay Coins / Fans, active partner untouched");
  ok(tr("training", T0 - 2 * DAY).capped === true, "clock moved back: cap still holds");
}

// Session D Commit 6/7: result-screen data, levels, chemistry fade / floor / catch-up.
async function sessionD() {
  const { s } = await fresh();
  career(s, 1, true);
  career(s, 2, true);
  const o3 = career(s, 3, true);
  eq(o3.moments.map((m) => m.kind), ["stage", "court", "partner"], "Match 3: three moments in order");
  eq(o3.coins, { before: 500, after: 775, parts: ["Win +100", "Rival +100", "Milestone I +75"] }, "Coins tile 500 → 775 with parts");
  eq(o3.fans, { before: 40, after: 85, parts: ["Win +20", "Rival +25"] }, "Fans tile 40 → 85");
  ok(o3.partner?.growthBefore === 24 && o3.partner.growthAfter === 36 && o3.partner.chemAfter === 6, "partner row 24 → 36 Growth, 6 Chemistry");
  ok(career(s, 4, false).moments.length === 0, "ordinary match: no pop-ups");
  ok(s.doc.courtsPlayed.join() === "bandra_garden,mumbai_local", "courts played tracked (NEW tag)");
  const q = s.completeMatch({ matchId: "qd", kind: "quick", won: true, partnerId: "anli" }, T0);
  ok(!q.fans && q.coins?.parts.join() === "Win +40", "Quick Play: Coins tile only");
  // Levels / stage cap: Mumbai Local unlocked → cap 500.
  const { levelView, growthCap } = await import("../meta/levels");
  ok(growthCap("mumbai.community.02") === 300 && growthCap("mumbai.local.04") === 500, "cap 300 Community Cup / 500 Mumbai Local");
  eq(levelView(140, "mumbai.community.02"), { level: 2, frac: 0.4, text: "40 / 100" }, "140 → Lv 2, 40/100");
  ok(levelView(300, "mumbai.community.03").max === "Win the Community Cup final to keep growing" && levelView(300, "mumbai.community.03").level === 3, "300 → Lv 3 at the Community Cup cap");
  // Fade: sign Upsi, play 3 with her → Anli −1, Rusty; then catch-up.
  (s.doc as any).coins = 5000;
  ok(s.signPartner("upsi", T0) && s.setTrainingPartner("upsi"), "Upsi signed, training partner");
  const a0 = s.doc.chemistryHalves["player+anli"];
  for (let i = 0; i < 3; i++) s.completeMatch({ matchId: `fu${i}`, kind: "scrimmage", won: true, partnerId: "upsi" }, T0);
  ok(s.doc.chemistryHalves["player+anli"] === a0 - 2 && s.doc.ledger.some((e) => e.sourceType === "chemistry_fade"), "3 apart → Anli −1 via chemistry_fade ledger");
  ok(s.doc.chemistryHalves["player+anli"] < s.doc.chemistryPeakHalves["player+anli"], "below peak → Rusty");
  const back = career(s, 1, true);
  ok(back.partner!.chemAfter - back.partner!.chemBefore === 3 && s.doc.chemistryHalves["player+anli"] === a0 - 2 + 6, "catch-up: +2 doubled up to the peak (+3)");
  ok(s.doc.apart["player+anli"] === 0 && s.doc.apart["player+upsi"] === 1, "played together resets; other partner counts apart");
  // Floor: never below the highest multiple of 25 reached.
  (s.doc as any).chemistryHalves["player+anli"] = 52; // 26
  (s.doc as any).chemistryPeakHalves["player+anli"] = 60; // 30 → floor 25
  for (let i = 0; i < 6; i++) s.completeMatch({ matchId: `fl${i}`, kind: "scrimmage", won: true, partnerId: "upsi" }, T0 + 2 * DAY);
  ok(s.chemistry("anli") === 25, "fade floor 25");
  // 8.2: "play for fun" (capped Training / Scrimmage with Upsi) never fades Anli.
  {
    const day = T0 + 5 * DAY;
    for (let i = 0; i < 3; i++) s.completeMatch({ matchId: `cu${i}`, kind: "scrimmage", won: true, partnerId: "upsi" }, day); // uses today's 3
    for (let i = 0; i < 2; i++) s.completeMatch({ matchId: `ct${i}`, kind: "training", won: false, partnerId: "upsi" }, day); // uses today's 2
    const ch = s.doc.chemistryHalves["player+anli"], apart = s.doc.apart["player+anli"], fades = s.doc.ledger.filter((e) => e.sourceType === "chemistry_fade").length;
    let allCapped = true;
    for (let i = 0; i < 6; i++) allCapped = s.completeMatch({ matchId: `cc${i}`, kind: i % 2 ? "training" : "scrimmage", won: true, partnerId: "upsi" }, day).capped === true && allCapped;
    ok(allCapped && s.doc.chemistryHalves["player+anli"] === ch && s.doc.apart["player+anli"] === apart && s.doc.ledger.filter((e) => e.sourceType === "chemistry_fade").length === fades, "capped sessions with Upsi leave Anli's Chemistry (and apart count) unchanged");
  }
  // 1v1: no fade.
  const h = s.doc.chemistryHalves["player+anli"], ap = s.doc.apart["player+anli"];
  s.completeMatch({ matchId: "solo", kind: "quick", won: true, singles: true }, T0);
  ok(s.doc.chemistryHalves["player+anli"] === h && s.doc.apart["player+anli"] === ap, "1v1 never fades");
  // Quick Play partner never changes Career / training partner.
  ok(s.setQuickPartner("upsi") && s.doc.activePartnerId === "anli" && s.doc.trainingPartnerId === "upsi" && buildSetup({ mode: "quick", difficulty: "CLUB" }, 1, s.doc).config.near.players[1].name === "Upsi", "Quick Play partner Upsi; Career partner stays Anli");
}

// Commit 9: rival looks (config only). RIVAL_SHEETS keys are read from
// sprites.ts (its require()s of .png can't load under node) and each must
// have its sheet file.
function commit9() {
  const fs = require("fs") as typeof import("fs");
  const path = require("path") as typeof import("path");
  const root = path.resolve(__dirname, "../../..");
  const src = fs.readFileSync(path.join(root, "src/game/render/sprites.ts"), "utf8");
  const block = src.slice(src.indexOf("export const RIVAL_SHEETS"), src.indexOf("};", src.indexOf("export const RIVAL_SHEETS")));
  const keys = new Set([...block.matchAll(/^\s+(rival_\w+):/gm)].map((m) => m[1]));
  ok(keys.size === 27 && keys.has("rival_qt_front") && [...keys].every((k) => fs.existsSync(path.join(root, `assets/images/${k}.png`))), "27 RIVAL_SHEETS keys (R12: + rival_qt_front), each with its sheet file");
  const yes = () => true, no = () => false;
  const looksOf = (n: number, signed: (id: string) => boolean = no) => careerSetup(careerMatch(CAREER_MATCH_IDS[n - 1]), "anli", 1, signed).rivalLooks;
  ok(CAREER_MATCH_IDS.map(careerMatch).filter((m) => m.enabled).every((m) => { const l = careerSetup(m, "anli", 1).rivalLooks; return l.length === 2 && l.every((k) => keys.has(k)); }), "every enabled Career match resolves both looks to a RIVAL_SHEETS key");
  eq(looksOf(1), ["rival_man1_ban", "rival_woman1_ban"], "Match 1 looks");
  eq(looksOf(2), ["rival_upsi_front", "rival_man2_dad"], "Match 2: Upsi unsigned plays her own look");
  const m2 = careerSetup(careerMatch(CAREER_MATCH_IDS[1]), "anli", 1, (id) => id === "upsi");
  ok(m2.rivalLooks[0] === "rival_woman1_dad" && m2.config.far.players[0].name === "Kiran", "Upsi signed → Match 2 slot 0 rival_woman1_dad (Kiran)");
  const m5 = careerSetup(careerMatch(CAREER_MATCH_IDS[4]), "anli", 1, (id) => id === "matz");
  ok(m5.rivalLooks[0] === "rival_man1_juh" && m5.config.far.players[0].name === "Vikram", "Matz signed → Match 5 slot 0 rival_man1_juh (Vikram)");
  ok(looksOf(5, yes)[1] === "rival_woman2_juh", "reserve rule touches only the recruit slot");
  // Quick Play: deterministic by seed (Career match (seed mod 12) + 1, recruit slot on its reserve look); singles = slot-1 look.
  let qpOk = true, singlesOk = true;
  for (let seed = 0; seed < 60; seed++) {
    const d = quickPlaySetup("CLUB", false, "anli", seed).rivalLooks;
    const cm = careerMatch(CAREER_MATCH_IDS[seed % 12]);
    const want = cm.looks!.map((l, i) => (cm.recruit?.slot === i ? cm.reserveLook! : l));
    qpOk = qpOk && d.join() === quickPlaySetup("CLUB", false, "anli", seed).rivalLooks.join() && d.join() === want.join();
    const sl = quickPlaySetup("CLUB", true, "anli", seed).rivalLooks;
    singlesOk = singlesOk && sl.length === 1 && sl[0] !== "rival_upsi_front" && sl[0] !== "rival_matz_front";
  }
  ok(qpOk, "Quick Play looks deterministic by seed (Matches 1–12, reserve looks)");
  ok(singlesOk, "Quick Play singles never uses Upsi or Matz");
  // Release 10: Quick Play never shows Upsi / Matz, whoever the partner is (600 seeds).
  let noRecruit = true;
  for (const partner of ["anli", "upsi", "matz"])
    for (let seed = 0; seed < 600; seed++)
      for (const singles of [false, true]) noRecruit = noRecruit && quickPlaySetup("CLUB", singles, partner, seed).rivalLooks.every((k) => k !== "rival_upsi_front" && k !== "rival_matz_front" && keys.has(k));
  ok(noRecruit, "Quick Play looks never include rival_upsi_front / rival_matz_front (600 seeds × Anli / Upsi / Matz)");
  // Every Career match: both looks → RIVAL_SHEETS, court → COURT_VISUALS (signed or not).
  const visuals = fs.readFileSync(path.join(root, "src/game/render/courts.ts"), "utf8");
  const vBlock = visuals.slice(visuals.indexOf("export const COURT_VISUALS"), visuals.indexOf("export function courtVisual"));
  const courtKeys = new Set([...vBlock.matchAll(/^  (\w+): \{/gm)].map((m) => m[1]));
  ok(CAREER_MATCH_IDS.map(careerMatch).every((m) => [no, yes].every((sg) => careerSetup(m, "anli", 1, sg).rivalLooks.every((k) => keys.has(k))) && !!m.court && courtKeys.has(m.court)), "every Career match: looks in RIVAL_SHEETS, court in COURT_VISUALS");
  const thumb = fs.readFileSync(path.join(root, "src/ui/CourtThumb.tsx"), "utf8");
  ok([...courtKeys].every((k) => { const m = thumb.match(new RegExp(`  ${k}: require\\("@/assets/images/([\\w.]+)"\\)`)); return !!m && fs.existsSync(path.join(root, `assets/images/${m[1]}`)); }), "every court has a thumbnail + image file");
  // Stage keys: TROPHY_BY_STAGE and STAGE_NAMES cover all four.
  const tBlock = src.slice(src.indexOf("export const TROPHY_BY_STAGE"), src.indexOf("};", src.indexOf("export const TROPHY_BY_STAGE")));
  const trophyKeys = [...tBlock.matchAll(/^\s+(\w+): require\("@\/assets\/images\/(\w+)\.webp"\)/gm)];
  const stageKeys = [...new Set(CAREER_MATCH_IDS.map((id) => id.split(".")[1]))];
  ok(stageKeys.join() === "community,local,tour,district" && stageKeys.every((k) => !!STAGE_NAMES[k] && trophyKeys.some((t) => t[1] === k)) && trophyKeys.every((t) => fs.existsSync(path.join(root, `assets/images/${t[2]}.webp`))), "TROPHY_BY_STAGE + STAGE_NAMES cover community / local / tour / district");
  ok(src.includes('matz: require("@/assets/images/partner_matz_back.png")') && fs.existsSync(path.join(root, "assets/images/partner_matz_back.png")), "CHARACTER_SHEETS.matz = partner_matz_back.png");
  eq(buildSetup({ mode: "training" }, 1, null).rivalLooks, ["rival_man1_ban", "rival_woman1_ban"], "Training uses Match 1 looks");
  eq(buildSetup({ mode: "scrimmage" }, 1, null).rivalLooks, ["rival_woman1_and", "rival_woman2_and"], "Scrimmage uses Match 4 looks");
}

async function release101() {
  const kinds = (o: { moments: { kind: string }[] }) => o.moments.map((x) => x.kind);
  {
    // Lv 1 → Lv 2 on Match 3: stage → court → level → partner unlock.
    const { s } = await fresh();
    s.devJumpTo(3);
    (s.doc as any).partners.anli.growth = 95;
    const o = career(s, 3, true);
    eq(kinds(o), ["stage", "court", "level", "partner"], "level-up moment queued after stage / court, before the partner unlock");
    const lv = o.moments.find((x) => x.kind === "level") as any;
    ok(lv.partnerId === "anli" && lv.level === 2 && !lv.atCap && o.moments.filter((x) => x.kind === "level").length === 1, "one level moment: Anli Lv 2");
  }
  {
    // Level-up that hits the Community Cup cap carries atCap; at the cap → none.
    const { s } = await fresh();
    (s.doc as any).partners.anli.growth = 195;
    const o = career(s, 1, true);
    const lv = o.moments.find((x) => x.kind === "level") as any;
    ok(lv && lv.level === 3 && lv.atCap === "community", "Lv 3 at the Community Cup cap → atCap (\"Win the … final to keep growing\")");
    (s.doc as any).partners.anli.growth = 295;
    const o2 = career(s, 1, true);
    ok(!o2.moments.some((x) => x.kind === "level") && s.doc.partners.anli.growth === 300, "reaching the stage cap (300): no level moment");
  }
  {
    // Crossing Chemistry 25 → one heart moment.
    const { s } = await fresh();
    (s.doc as any).chemistryHalves["player+anli"] = 48;
    (s.doc as any).chemistryPeakHalves["player+anli"] = 48;
    const o = career(s, 1, true);
    const h = o.moments.filter((x) => x.kind === "heart") as any[];
    ok(h.length === 1 && h[0].chemistry === 25 && h[0].partnerId === "anli", "crossing Chemistry 25 emits one heart moment");
    const o2 = career(s, 2, true);
    ok(!o2.moments.some((x) => x.kind === "heart"), "no heart moment until the next 25");
  }
  {
    // A Training match that levels the partner emits the level moment too.
    const { s } = await fresh();
    (s.doc as any).partners.anli.growth = 95;
    const o = s.completeMatch({ matchId: "tr-lv", kind: "training", won: true, partnerId: "anli" }, T0);
    eq(kinds(o), ["level"], "Training win Lv 1 → Lv 2: level moment");
  }
  {
    // Stage-final first clear writes career.trophies[stageKey].
    const { s, mem } = await fresh();
    s.devJumpTo(3);
    s.completeMatch({ matchId: "tf3", kind: "career", won: true, careerMatchId: CAREER_MATCH_IDS[2], partnerId: "anli", court: "bandra_garden", score: "11–7" }, T0);
    eq(s.doc.career.trophies.community, { wonAt: T0, score: "11–7", rival: "Colaba Kings", partnerId: "anli", court: "Bandra Garden" }, "trophy record: date, score, rival, partner, court");
    s.completeMatch({ matchId: "tf3b", kind: "career", won: true, careerMatchId: CAREER_MATCH_IDS[2], partnerId: "anli", score: "11–0" }, T0 + 1);
    ok(s.doc.career.trophies.community.score === "11–7" && Object.keys(s.doc.career.trophies).join() === "community", "replay of a won final keeps the first record");
    await s.flush();
    ok(JSON.parse(mem.get("pb.meta")!).career.trophies.community.rival === "Colaba Kings", "trophies persisted");
    // Old save without trophies: already-won stages show as won.
    const old = new Map<string, string>([["pb.meta", JSON.stringify({ schemaVersion: 1, guestId: "g_old", career: { cleared: CAREER_MATCH_IDS.slice(0, 6), nextMatchId: CAREER_MATCH_IDS[6] } })]]);
    const so = new MetaStore({ getItem: async (k) => old.get(k) ?? null, setItem: async (k, v) => void old.set(k, v) }, () => 0.5);
    await so.load(T0);
    ok(JSON.stringify(so.doc.career.trophies) === "{}" && trophiesWon(so.doc).join() === "community,local", "old save loads; Community Cup + Local Series show as won");
    eq(shareText(["community", "local"]), "🏆 2 of 4 Maharashtra Circuit trophies in Pickle-Ballers: Community Cup, Mumbai Local. Next stop: Maharashtra Tour.", "share text");
  }
  {
    // DEV jump to Match 7.
    const { s } = await fresh();
    const coins = s.doc.coins, writes0 = s.writes;
    s.devJumpTo(7);
    await s.flush();
    ok(s.doc.career.cleared.length === 6 && s.doc.career.cleared.join() === CAREER_MATCH_IDS.slice(0, 6).join() && s.doc.career.nextMatchId === "mumbai.tour.07", "DEV jump 7: 6 cleared, next = mumbai.tour.07");
    ok(s.doc.partners.upsi.signable && s.doc.partners.matz.signable && !s.doc.partners.upsi.signed && !s.doc.partners.matz.signed, "DEV jump 7: Upsi and Matz signable, not signed");
    ok(s.doc.coins === coins && s.doc.fans === 0 && s.doc.partners.anli.growth === 0 && Object.keys(s.doc.milestones).length === 0 && s.writes === writes0 + 1, "DEV jump 7: Coins / Fans / Growth / milestones unchanged, one save");
    s.devJumpTo(5);
    ok(s.doc.partners.upsi.signable && !s.doc.partners.matz.discovered && s.doc.career.nextMatchId === "mumbai.local.05", "DEV jump 5: Upsi signable, Matz not yet met");
  }
  {
    // Sheet eviction: exactly the current set (+ the prefetched next set) stays decoded.
    const disposed: number[] = [];
    let failsLeft = 0;
    const c = new SheetCache<{ id: number; dispose: () => void }>(async (m) => {
      if (failsLeft > 0) { failsLeft--; throw new Error("net"); }
      return { id: m, dispose: () => disposed.push(m) };
    }, [1, 1]);
    const loadSet = async (mods: number[]) => { c.setCurrent(mods); await Promise.all(mods.map((m) => c.load(m))); };
    await loadSet([1, 2, 3, 4]);
    await loadSet([1, 2, 5, 6]);
    eq([...c.cache.keys()].sort(), [1, 2, 5, 6], "eviction: only the current set stays");
    ok(disposed.sort().join() === "3,4", "eviction: evicted sheets disposed");
    c.prefetch([7, 8]);
    await Promise.all([c.load(7), c.load(8)]);
    eq([...c.cache.keys()].sort(), [1, 2, 5, 6, 7, 8], "prefetched next set kept alongside the current set");
    await loadSet([1, 2, 7, 8]);
    eq([...c.cache.keys()].sort(), [1, 2, 7, 8], "next match: previous rivals evicted");
    failsLeft = 2;
    c.setCurrent([1, 2, 9]);
    ok((await c.load(9)).id === 9, "a sheet that fails twice loads on the third try");
    failsLeft = 3;
    c.setCurrent([1, 2, 10]);
    let failed = false;
    try { await c.load(10); } catch { failed = true; }
    ok(failed && !c.cache.has(10), "three failures → rejected (placeholder)");
  }
}

// Release 10.2 Part C: tutorial save, rewards, Match 1 prompt, events.
async function release102C() {
  const sim = { phase: "waiting_serve", kitchenMode: "hold" as string | null, score: { servingTeam: "far" }, lastFault: null as any, server: false, cue: null as string | null, humanIsServer() { return this.server; }, humanSmashCuePhase() { return this.cue; } };
  const contact = (shotType: string, o: Partial<{ isServe: boolean; isVolley: boolean; slot: number; team: string; miss: boolean }> = {}) => ({ slot: 0, team: "near", shotType, isServe: false, isVolley: false, miss: false, ...o });
  {
    const { s } = await fresh();
    const doc0 = JSON.parse(JSON.stringify(s.doc));
    ok(showTutorialCard(s.doc) && s.doc.tutorial.steps.length === 0, "fresh save: tutorial offered, no steps");
    analytics.recent();
    tutorialEvents.started("welcome", false);
    const run = new TutorialRun(s.doc.tutorial.steps, 0);
    eq([...LESSON_IDS], ["serve", "bounce", "net", "back", "smash", "lob"], "R11: LESSON_IDS order");
    const card0 = run.cardFor(sim)!;
    ok(card0[0] === "Practice match. Six shots and you're ready." && run.current === "bounce", "intro + bounce lesson first (the rival serves)");
    ok(card0.length === 2, "R11: one short intro line + one lesson line");
    run.onContact(contact("drive"), sim);
    const t1 = run.onPointEnd(sim)!;
    ok(t1.id === "bounce" && !t1.auto, "bounce ticks on a ball that bounced");
    s.tutorialTick(t1.id);
    tutorialEvents.lesson(t1.id, t1.chances, t1.auto);
    // Serve waits for the human's serve.
    sim.server = false;
    run.cardFor(sim);
    ok(run.current === null, "serve waits until the human serves");
    run.onPointEnd(sim);
    sim.server = true;
    run.cardFor(sim);
    ok(run.current === "serve", "serve lesson on the human's serve");
    run.onContact(contact("serve", { isServe: true }), sim);
    run.onContact(contact("drive", { slot: 2, team: "far" }), sim);
    s.tutorialTick(run.onPointEnd(sim)!.id);
    sim.server = false;
    // Net: 3 missed chances → ticks (auto).
    run.cardFor(sim);
    ok(run.current === "net", "net next");
    sim.kitchenMode = "retreat";
    run.onContact(contact("drive"), sim);
    ok(run.onPointEnd(sim) === null && run.onPointEnd(sim) === null, "net: missed chances don't tick");
    const auto = run.onPointEnd(sim)!;
    ok(auto.id === "net" && auto.auto && auto.chances === 3, "a lesson with 3 missed chances ticks");
    ok(run.cardFor(sim)!.includes("Close enough. You'll see it again in Career."), "close-enough line after an auto tick");
    s.tutorialTick("net");
    // Leave: steps kept; a new run starts at the first unticked lesson.
    tutorialEvents.left(run.steps.length);
    await s.flush();
    ok([...s.doc.tutorial.steps].sort().join() === "bounce,net,serve" && !s.doc.tutorial.done, "Leave keeps ticked steps (LESSON_IDS order)");
    const run2 = new TutorialRun(s.doc.tutorial.steps, 0);
    const resumeCard = run2.cardFor(sim)!;
    ok(resumeCard[0] === "Welcome back. Let's pick up where we left off." && !resumeCard.join(" ").includes("Practice match"), "R11: a resumed tutorial opens with Welcome back…");
    ok(run2.current === "back", "next start begins at the first unticked lesson (back)");
    sim.kitchenMode = "retreat";
    run2.onFrame(sim);
    ok(run2.onPointEnd(sim)?.id === "back", "back ticks on BACK");
    sim.kitchenMode = "hold";
    run2.cardFor(sim);
    ok(run2.current === "smash", "smash after back");
    sim.cue = "ready";
    run2.onFrame(sim);
    run2.onContact(contact("smash", { isVolley: true }), sim);
    ok(run2.onPointEnd(sim)?.id === "smash", "smash ticks on a human smash");
    sim.cue = null;
    run2.cardFor(sim);
    run2.onContact(contact("lob"), sim);
    ok(run2.onPointEnd(sim)?.id === "lob" && run2.finished, "lob ticks on a human lob; all six → finished");
    for (const id of ["smash", "lob", "back"]) s.tutorialTick(id);
    const coins = s.tutorialComplete(T0 + 5, [...LESSON_IDS]);
    tutorialEvents.completed(120, false);
    ok(coins === 100 && s.doc.coins === doc0.coins + 100 && s.doc.tutorial.done && s.doc.tutorial.doneAt === T0 + 5, "ticking all six sets done and grants exactly 100 Coins");
    ok(s.tutorialComplete(T0 + 9, [...LESSON_IDS]) === 0 && s.doc.coins === doc0.coins + 100 && s.doc.tutorial.doneAt === T0 + 5, "completing again grants 0");
    ok(!showTutorialCard(s.doc), "showTutorialCard false once done (Home tile gone)");
    const same = ["fans", "partners", "chemistryHalves", "daily", "career", "courtsPlayed", "milestones", "namedRivals"].every((k) => JSON.stringify((s.doc as any)[k]) === JSON.stringify(doc0[k]));
    const newLedger = s.doc.ledger.slice(doc0.ledger.length);
    ok(same && newLedger.length === 1 && newLedger[0].sourceType === "tutorial" && newLedger[0].currency === "coins", "a tutorial writes no Fans, Growth, Chemistry, daily usage or Career progress (one ledger entry: +100 Coins)");
    const ev = analytics.recent().filter((e) => e.event.startsWith("tutorial_"));
    const find = (n: string) => ev.find((e) => e.event === n)?.props as any;
    ok(find("tutorial_started")?.from === "welcome" && find("tutorial_started")?.replay === false, "tutorial_started { from, replay }");
    ok(find("tutorial_lesson")?.id === "bounce" && find("tutorial_lesson")?.chances === 1 && find("tutorial_lesson")?.auto === false, "tutorial_lesson { id, chances, auto }");
    ok(find("tutorial_left")?.lessonsDone === 3, "tutorial_left { lessonsDone }");
    ok(find("tutorial_completed")?.seconds === 120 && find("tutorial_completed")?.replay === false, "tutorial_completed { seconds, replay }");
  }
  {
    const { s } = await fresh();
    ok(showMatch1Prompt(s.doc, CAREER_MATCH_IDS[0]) && !showMatch1Prompt(s.doc, CAREER_MATCH_IDS[1]), "Match 1 pop-up shows while the tutorial is offered");
    s.tutorialPrompted();
    ok(!showMatch1Prompt(s.doc, CAREER_MATCH_IDS[0]) && s.doc.tutorial.careerPrompted && !s.doc.tutorial.hidden, "Match 1 pop-up shows once; sets careerPrompted, hidden unchanged");
    const { s: h } = await fresh();
    h.tutorialHide();
    ok(!showTutorialCard(h.doc) && !showMatch1Prompt(h.doc, CAREER_MATCH_IDS[0]), "hidden: no Home tile, no Match 1 pop-up");
    const old = new Map<string, string>([["pb.meta", JSON.stringify({ schemaVersion: 1, guestId: "g_old" })]]);
    const so = new MetaStore({ getItem: async (k) => old.get(k) ?? null, setItem: async (k, v) => void old.set(k, v) }, () => 0.5);
    await so.load(T0);
    ok(so.doc.tutorial.done === false && so.doc.tutorial.hidden === false && so.doc.tutorial.steps.length === 0, "old save without tutorial loads with done: false, hidden: false");
  }
}

// Release 10.2 Part B: settings.haptics.
async function release102B() {
  const { s, mem } = await fresh();
  ok(s.doc.settings.haptics === true, "settings.haptics defaults to on");
  ok(s.setHaptics(false) && !s.setHaptics(false), "setHaptics writes once per change");
  await s.flush();
  const s2 = new MetaStore({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) }, () => 0.5);
  await s2.load(T0);
  ok(s2.doc.settings.haptics === false, "settings.haptics survives a reload");
  const old = new Map<string, string>([["pb.meta", JSON.stringify({ schemaVersion: 1, guestId: "g_old" })]]);
  const so = new MetaStore({ getItem: async (k) => old.get(k) ?? null, setItem: async (k, v) => void old.set(k, v) }, () => 0.5);
  await so.load(T0);
  ok(so.doc.settings.haptics === true, "old save without settings loads with haptics on");
}

// Release 11 Part A: you serve the tutorial's first point.
async function release11A() {
  const { GameSimulation } = await import("../sim/GameSimulation");
  const { tutorialSetup } = await import("../meta/matchSetup");
  let human = 0;
  for (let i = 0; i < 40; i++) {
    const sim = new GameSimulation(tutorialSetup("anli", 9000 + i).config);
    if (sim.humanIsServer() && sim.serverSlot === sim.controllers.indexOf("LOCAL_HUMAN")) human++;
  }
  eq(human, 40, "R11: a fresh tutorial's first point is served by the human (40 seeds)");
}

// Release 12 Part B: the picker opens when it should; player survives a reload.
async function release12B() {
  const { pickerOpenMode, humanLookOf } = await import("../meta/playerLook");
  const store = (m: Map<string, string>) => new MetaStore({ getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => void m.set(k, v) }, () => 0.5);
  const fresh = store(new Map());
  await fresh.load(Date.now());
  const p0 = fresh.doc.player;
  ok(p0.body === "woman1" && p0.skin === "medium" && p0.shirt === "teal" && p0.country === "IN" && /^\d{4}-\d{2}-\d{2}$/.test(p0.joinedAt) && p0.chosen === false, "R12: fresh save player defaults (woman1 · medium · teal · IN · today · chosen false)");
  ok(pickerOpenMode(false, p0) === "first", "R12: a fresh save opens the picker before Home");
  // An R11-shaped save (a name saved, no player field).
  const old = new Map<string, string>();
  const r11 = JSON.parse(JSON.stringify(fresh.doc));
  delete r11.player;
  old.set("pb.meta", JSON.stringify(r11));
  const so = store(old);
  await so.load(Date.now());
  ok(so.doc.player.chosen === false && so.doc.player.body === "woman1", "R12: an old save without player gets the defaults and chosen: false");
  ok(pickerOpenMode(true, so.doc.player) === "existing", "R12: an R11 save with a name opens the picker once (names prefilled, no Pick for me)");
  const src = require("fs").readFileSync(require("path").join(__dirname, "../../../app/choose-player.tsx"), "utf8");
  ok(src.includes('from === "first" ? (') && src.includes("testID=\"picker-random\"") && src.includes('from === "locker" ? "SAVE" : "LET\'S PLAY"'), "R12: Pick for me only on first launch; LET'S PLAY / SAVE wording");
  so.setPlayer({ body: "man2", skin: "wheatish", shirt: "black", country: "AE" });
  await so.flush();
  ok(pickerOpenMode(true, so.doc.player) === null, "R12: after LET'S PLAY / SAVE it never opens again by itself");
  const again = store(old);
  await again.load(Date.now());
  const p = again.doc.player;
  ok(p.body === "man2" && p.skin === "wheatish" && p.shirt === "black" && p.country === "AE" && p.chosen === true && p.joinedAt === so.doc.player.joinedAt, "R12: player survives a reload");
  eq(humanLookOf(p), { sheet: "player_man2_wheatish", shirt: "black" }, "R12: the match uses player_<body>_<skin> for the human");
  const mt = require("fs").readFileSync(require("path").join(__dirname, "../../../app/match.tsx"), "utf8");
  ok(mt.includes("humanLookOf(meta.loaded ? meta.doc.player : null)") && mt.includes("playerLook: humanLook"), "R12: match.tsx passes the save's look to the sprites");
  // A skin the body does not offer falls back inside that body's skins.
  const bad = new Map<string, string>([["pb.meta", JSON.stringify({ ...r11, player: { body: "man1", skin: "medium", shirt: "pink", country: "ZZ", joinedAt: "x", chosen: true } })]]);
  const sb = store(bad);
  await sb.load(Date.now());
  ok(sb.doc.player.body === "man1" && sb.doc.player.skin !== "medium" && sb.doc.player.shirt === "teal" && sb.doc.player.country === "IN", "R12: invalid skin / shirt / country fall back");
}

// Release 12 Part C: Passport pages, stamps, home court, Passport play pays like Quick Play.
async function release12C() {
  const { passportPages, courtUnlocked } = await import("../meta/passport");
  const { buildSetup } = await import("../meta/matchSetup");
  const ids = CAREER_MATCH_IDS as readonly string[];
  const count = (n: number) => passportPages(ids.slice(0, n) as string[]).length;
  const want = (n: number) => {
    const open = ["bandra_garden", "mumbai_local", "nashik", "mahabaleshwar", "pune", "maharashtra_night"].filter((c) => courtUnlocked(c as any, ids.slice(0, n) as string[])).length;
    return 1 + open + Math.ceil((6 - open) / 4);
  };
  ok(count(0) === want(0) && count(0) === 4, "R12: fresh save = 1 + 1 court + ceil(5/4) = 4 pages");
  ok(count(3) === want(3) && count(3) === 4, "R12: after Match 3 = 1 + 2 + 1 = 4 pages");
  ok(count(12) === 7, "R12: after Match 12 = 1 + 6 = 7 pages");
  ok(!courtUnlocked("mumbai_local", ids.slice(0, 2) as string[]) && courtUnlocked("mumbai_local", ids.slice(0, 3) as string[]) && courtUnlocked("pune", ids.slice(0, 10) as string[]), "R12: a court unlocks when its first match is playable");
  const mem = new Map<string, string>();
  const s = new MetaStore({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) }, () => 0.5);
  const day1 = new Date(2026, 11, 10, 15).getTime();
  await s.load(day1);
  ok(s.doc.passport.homeCourt === "bandra_garden" && Object.keys(s.doc.passport.stamps).length === 0, "R12: passport default (no stamps, home Bandra)");
  ok(buildSetup({ mode: "quick", difficulty: "CLUB" }, 1, s.doc as any).config.court === "bandra_garden" && buildSetup({ mode: "training" }, 1, s.doc as any).config.court === "bandra_garden", "R12: Quick Play / Training start on the home court (Bandra by default)");
  s.completeMatch({ matchId: "q1", kind: "quick", won: false, court: "pune" }, day1);
  ok(!s.doc.passport.stamps.pune, "R12: a loss sets no stamp");
  const c0 = s.doc.coins;
  const o = s.completeMatch({ matchId: "q2", kind: "quick", won: true, court: "pune" }, day1);
  ok(s.doc.passport.stamps.pune === "2026-12-10" && o.stamp === "pune", "R12: first win at a court (Quick Play) stamps it with that day's date");
  ok(s.doc.coins - c0 === 40 && s.doc.daily.quick === 2, "R12: Passport PLAY pays exactly Quick Play's +40 and counts in its daily cap");
  s.completeMatch({ matchId: "q3", kind: "quick", won: true, court: "pune" }, new Date(2026, 11, 11, 15).getTime());
  ok(s.doc.passport.stamps.pune === "2026-12-10", "R12: a stamp is set once");
  s.completeMatch({ matchId: "t1", kind: "training", won: true, court: "nashik" }, day1);
  ok(!!s.doc.passport.stamps.nashik, "R12: any mode (Training) stamps");
  ok(s.setHomeCourt("pune") && !s.setHomeCourt("pune") && s.doc.passport.homeCourt === "pune", "R12: MAKE HOME COURT sets one home court");
  ok(buildSetup({ mode: "quick", difficulty: "PRO" }, 1, s.doc as any).config.court === "pune" && buildSetup({ mode: "training" }, 1, s.doc as any).config.court === "pune" && buildSetup({ mode: "quick", difficulty: "PRO", court: "nashik" }, 1, s.doc as any).config.court === "nashik", "R12: Quick Play / Training then start there; Passport PLAY uses its court");
  await s.flush();
  const again = new MetaStore({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) });
  await again.load(day1);
  ok(again.doc.passport.homeCourt === "pune" && again.doc.passport.stamps.pune === "2026-12-10", "R12: passport survives a reload");
}

// Release 12 Part D: the QT arc.
async function release12D() {
  const E = await import("../meta/economyConfig");
  const { buildSetup } = await import("../meta/matchSetup");
  const { rosterStatus, discoveredPartners } = await import("../meta/team");
  const mt = require("fs").readFileSync(require("path").join(__dirname, "../../../app/match.tsx"), "utf8");
  ok(E.QT_COURTSIDE_MATCH === 10 && mt.includes("courtside: match.setup.careerId === CAREER_MATCH_IDS[QT_COURTSIDE_MATCH - 1]"), "R12: QT courtside appears in Match 10 only");
  ok(Object.keys(E.AFTER_WIN_TALK).join() === "10,12" && mt.includes("outcome?.firstClear && nearWon"), "R12: the after-Match-10 line shows once (first-clear win only)");
  const mem = new Map<string, string>();
  const s = new MetaStore({ getItem: async (k) => mem.get(k) ?? null, setItem: async (k, v) => void mem.set(k, v) }, () => 0.5);
  const now = Date.now();
  await s.load(now);
  s.devJumpTo(12);
  ok(!s.doc.partners.qt?.signable && !discoveredPartners(s.doc).includes("qt"), "R12: QT not signable before winning Match 12");
  s.completeMatch({ matchId: "m12l", kind: "career", won: false, careerMatchId: "mumbai.district.12", court: "maharashtra_night" }, now);
  ok(!s.doc.partners.qt?.signable, "R12: a Match 12 loss does not unlock QT");
  const o = s.completeMatch({ matchId: "m12w", kind: "career", won: true, careerMatchId: "mumbai.district.12", court: "maharashtra_night" }, now);
  ok(!!s.doc.partners.qt?.signable && o.moments.some((m) => m.kind === "partner" && m.partnerId === "qt" && m.flag === "signable"), "R12: QT signable only after winning Match 12");
  ok(E.SIGN_COST.qt === 1500, "R12: SIGN_COST.qt = rc qt_sign_cost (1500)");
  s.grant("test:coins", "coins", 5000, { sourceType: "test", sourceId: "t" }, now);
  const c0 = s.doc.coins;
  ok(rosterStatus(s.doc, "qt").kind === "sign" && s.signPartner("qt", now) && c0 - s.doc.coins === 1500 && s.doc.partners.qt.signed && discoveredPartners(s.doc).includes("qt"), "R12: signing QT costs 1500 Coins and adds her to the Team grid");
  const pressure = E.CAREER_MATCH_IDS.map((id) => !!buildSetup({ mode: "career", careerId: id }, 1, s.doc as any).config.humanRallyPressure);
  ok(pressure.join() === "false,false,false,false,false,false,false,false,false,true,true,true", "R12: humanRallyPressure unchanged for Matches 10–12");
}

// Release 11 Part B: settings.usageData + old saves.
async function release11B() {
  const { s, mem } = await fresh();
  ok(s.doc.settings.usageData === true, "R11: usageData defaults to on");
  s.setUsageData(false);
  await s.flush();
  const s2 = new MetaStore({ getItem: async (k) => mem.get(k) ?? null, setItem: async () => {} }, () => 0.5);
  await s2.load(T0);
  ok(s2.doc.settings.usageData === false, "R11: usageData survives a reload");
  const { sanitiseSave } = await import("../meta/metaStore");
  const old = JSON.parse(JSON.stringify(s.doc));
  delete old.settings.usageData;
  delete old.career.tries;
  ok(sanitiseSave(old, T0).settings.usageData === true, "R11: an old save without usageData loads as on");
  // A 10.2-shaped save (no R11 fields).
  const r102 = { schemaVersion: 1, coins: 640, gems: 0, fans: 85, career: { cleared: ["mumbai.community.01"], nextMatchId: "mumbai.community.02", firstClearWins: 1, firstClearLosses: 0, trophies: {}, talkSeen: ["mumbai.community.01"] }, settings: { haptics: false }, tutorial: { done: false, hidden: false, steps: ["bounce"] } };
  const l = sanitiseSave(r102, T0);
  ok(l.coins === 640 && l.settings.haptics === false && l.settings.usageData === true && JSON.stringify(l.career.tries) === "{}" && l.career.cleared.length === 1 && l.tutorial.steps.join() === "bounce", "R11: a 10.2-shaped save loads with every new field defaulted");
}

// Release 11 Part C: tutorial smash freeze.
async function release11C() {
  const { GameSimulation } = await import("../sim/GameSimulation");
  const { tutorialSetup } = await import("../meta/matchSetup");
  const { MAX_CHANCES } = await import("../meta/tutorial");
  let lessons = 0, badFreeze = 0, otherLessonFreeze = 0;
  for (let i = 0; i < 40; i++) {
    const sim = new GameSimulation(tutorialSetup("anli", 7000 + i).config);
    const run = new TutorialRun(["serve", "bounce", "net", "back", "lob"], 0);
    const other = new TutorialRun(["serve", "bounce", "net", "smash", "lob"], 0);
    let cardKey = -1, points = 0, ticked: any = null;
    const freezesPerPoint = new Map<number, number>();
    for (let t = 0; t < 60 * 60 * 30 && !ticked; t++) {
      if (sim.phase === "waiting_serve" && cardKey !== sim.stats.pointsPlayed) {
        cardKey = sim.stats.pointsPlayed;
        run.cardFor(sim);
        other.cardFor(sim);
      }
      if (other.freezeDue(sim)) otherLessonFreeze++;
      if (run.freezeDue(sim)) {
        freezesPerPoint.set(sim.stats.pointsPlayed, (freezesPerPoint.get(sim.stats.pointsPlayed) ?? 0) + 1);
        sim.toggleSmash(); // the scripted human taps SMASH during the freeze
        sim.submitSwipe({ dx: 10, dy: -60, power: 0.3, tap: false, speed: 500 }); // then swipes ("Gold ring: now swipe!")
      }
      if (sim.kitchenMode !== "hold" && sim.kitchenCooldownLeft() === 0) sim.toggleKitchenMode();
      if (sim.humanIsServer() && !sim.hasBufferedSwipe()) sim.submitSwipe({ dx: 0, dy: -140, power: 0.6, tap: false });
      if (sim.humanCanHit() && !sim.hasBufferedSwipe()) sim.submitSwipe({ dx: 10, dy: -60, power: 0.3, tap: false, speed: 500 });
      sim.step();
      for (const ev of sim.consumeContactEvents()) run.onContact(ev, sim);
      sim.consumeBounceEvents();
      run.onFrame(sim);
      if (sim.stats.pointsPlayed !== points) {
        points = sim.stats.pointsPlayed;
        ticked = run.onPointEnd(sim);
        other.onPointEnd(sim);
      }
    }
    if (ticked && ticked.id === "smash" && !ticked.auto && ticked.chances <= MAX_CHANCES) lessons++;
    if ([...freezesPerPoint.values()].some((n) => n > 1)) badFreeze++;
  }
  console.log(`  R11 smash lesson: tap SMASH in the freeze, then swipe → smash in ${lessons}/40`);
  ok(lessons >= 30, "R11: tutorial smash via the freeze in ≥ 30 of 40 seeds");
  ok(badFreeze === 0, "R11: at most one freeze per point");
  ok(otherLessonFreeze === 0, "R11: the freeze happens in the smash lesson only");
}

// Release 11 Part D: Daily challenge.
async function release11D() {
  const daily = await import("../meta/daily");
  const { homeThirdTile } = await import("../meta/home");
  const { dayKeyOf } = await import("../meta/metaStore");
  const { s } = await fresh();
  ok(!daily.dailyUnlocked(s.doc) && homeThirdTile(s.doc) === "tutorial", "R11: Daily locked before Match 2; third tile = Tutorial (offered)");
  career(s, 1, true);
  ok(!daily.dailyUnlocked(s.doc), "R11: still locked after Match 1");
  career(s, 2, true);
  ok(daily.dailyUnlocked(s.doc) && homeThirdTile(s.doc) === "daily", "R11: unlocked after Match 2; third tile = Daily");
  // Weekday → twist table (2026-11-16 is a Monday).
  const names = [16, 17, 18, 19, 20, 21, 22].map((d) => daily.twistFor(`2026-11-${d}`));
  eq(names.map((t) => t.name), ["Quick fire", "Clutch", "Late start", "Singles sprint", "Comeback", "Long game", "Classic"], "R11: weekday → twist names");
  const cfg = (d: number, cleared: string[] = []) => daily.dailySetup(`2026-11-${d}`, cleared, "anli", 1).config;
  ok(JSON.stringify(cfg(16).ruleModifiers) === '{"pointsToWin":7,"winBy":2}' && cfg(16).format === "doubles", "Mon: first to 7, win by 2");
  ok(JSON.stringify(cfg(17).startingScore) === '{"near":8,"far":8,"servingTeam":"near","serverNumber":1}', "Tue: 8–8, you serve");
  ok(JSON.stringify(cfg(18).startingScore) === '{"near":0,"far":3,"servingTeam":"near","serverNumber":1}', "Wed: 0–3, you serve");
  ok(cfg(19).format === "singles" && cfg(19).far.players.length === 1 && cfg(19).near.players.length === 1 && JSON.stringify(cfg(19).ruleModifiers) === '{"pointsToWin":7,"winBy":2}', "Thu: singles to 7, first rival only");
  ok(JSON.stringify(cfg(20).startingScore) === '{"near":3,"far":4,"servingTeam":"far","serverNumber":1}', "Fri: 3–4, they serve");
  ok(JSON.stringify(cfg(21).ruleModifiers) === '{"pointsToWin":15,"winBy":2}', "Sat: first to 15");
  ok(cfg(22).ruleModifiers === undefined && cfg(22).startingScore === undefined && cfg(22).format === "doubles", "Sun: classic");
  const m3 = careerMatch(CAREER_MATCH_IDS[2]);
  const c3 = cfg(22, CAREER_MATCH_IDS.slice(0, 2) as unknown as string[]);
  ok(c3.far.players.map((p) => p.profileId).join() === m3.ai.join() && c3.far.players.map((p) => p.personality).join() === m3.personalities.join() && c3.court === m3.court, "R11: rivals + court = the next uncleared Career match's");
  const press = CAREER_MATCH_IDS.map((_, i) => !!cfg(22, CAREER_MATCH_IDS.slice(0, i) as unknown as string[]).humanRallyPressure);
  ok(press.join() === "false,false,false,false,false,false,false,false,false,true,true,true" && !!cfg(22, [...CAREER_MATCH_IDS]).humanRallyPressure, "R11: humanRallyPressure only when the rivals come from Matches 10–12");
  // Rewards.
  const day1 = new Date(2026, 10, 20, 10).getTime();
  const coins0 = s.doc.coins, quick0 = s.doc.daily.quick;
  const win = (t: number, won: boolean, id: string) => s.completeMatch({ matchId: id, kind: "daily", won, dailyDay: dayKeyOf(t), partnerId: "anli" }, t);
  const o1 = win(day1, true, "d1");
  ok(s.doc.coins === coins0 + 80 && o1.dailyFirst === true, "R11: first win of the day grants exactly 80 Coins");
  win(day1 + 3600e3, true, "d2");
  win(day1 + 7200e3, false, "d3");
  ok(s.doc.coins === coins0 + 80, "R11: a second win the same day and a loss grant 0");
  win(day1 + 86400e3, true, "d4");
  ok(s.doc.coins === coins0 + 160 && s.doc.daily.quick === quick0, "R11: a win the next day grants 80; Quick Play cap unchanged");
  for (let i = 2; i < 20; i++) win(day1 + i * 86400e3, true, `dx${i}`);
  ok(s.doc.dailyChallenge.wins.length === 14, "R11: wins keeps at most 14 dates");
}

(async () => {
  await release11D();
  await release11C();
  await release11B();
  await release11A();
  await commit4();
  await release101();
  await release102B();
  await release102C();
  await commit5();
  await sessionD();
  commit9();
  await release12B();
  await release12C();
  await release12D();
  console.log(`=== PHASE 1C RESULT: ${pass} passed, ${fail} failed ===`);
  if (fail) process.exitCode = 1;
})();
