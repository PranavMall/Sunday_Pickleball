import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Image as RNImage, Platform, Pressable, Share, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { Text } from "@/src/ui/Text";
import * as NavigationBar from "expo-navigation-bar";
import * as Haptics from "expo-haptics";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GameSimulation, MATCH, type MatchConfig } from "@/src/game";
import { buildSetup, showTalk, type LaunchParams, type MatchSetup } from "@/src/game/meta/matchSetup";
import { INPUT, KITCHEN } from "@/src/game/config/tuning";
import { makeProjector } from "@/src/game/render/perspective";
import { CourtRenderer } from "@/src/game/render/CourtRenderer";
import { END_SEQ_S, FarSpriteAnimator, NearSpriteAnimator } from "@/src/game/render/spriteAnim";
import { courtLoadStatus, portraitLoadStatus, sheetPrefetch, spriteLoadStatus } from "@/src/game/render/sprites";
import { courtVisual } from "@/src/game/render/courts";
import { analytics, crashReporting } from "@/src/game/services/analytics";
import { gameEvents, PerfCounter } from "@/src/game/meta/events";
import { sfx, SFX_AVAILABLE, SFX_ENABLED } from "@/src/game/services/sfx";
import { logMatchResult } from "@/src/game/services/matchLog";
import { initMeta, meta } from "@/src/game/meta";
import { newMatchId, type MatchOutcome } from "@/src/game/meta/metaStore";
import { nextGoal } from "@/src/game/meta/goals";
import { AFTER_WIN_TALK, CAREER_MATCH_IDS, careerMatch, COURT_NAMES, PARTNERS, QT_COURTSIDE_MATCH, STAGE_NAMES, type CourtId, type PartnerId } from "@/src/game/meta/economyConfig";
import { shareMessage } from "@/src/game/meta/share";
import { trophiesWon } from "@/src/game/meta/trophies";
import { careerMatchLabel } from "@/src/game/meta/goals";
import { levelView } from "@/src/game/meta/levels";
import { Celebration, momentChip, ResultCard, type ResultButton, type ResultPartner } from "@/src/ui/MatchEnd";
import { getIdentity, teamCode } from "@/src/game/services/profile";
import { Fullscreen } from "@/src/components/fullscreen";
import { FAULT_HINT_SECONDS, FAULT_LABEL_SECONDS, faultLabelFor, showHintForPoint } from "@/src/game/faultLabel";
import { makeStyles } from "@/src/theme";
import { KB_SIZE, KitchenButton, LobButton, SmashButton } from "@/src/ui/TacticalButtons";
import { To15Pill } from "@/src/game/meta/to15";
import { LESSON_IDS, SMASH_ARMED_LINE, SMASH_FREEZE_LINE, TutorialRun, tutorialEvents, type LessonId, type TutorialFrom } from "@/src/game/meta/tutorial";
import { TutorialLayer } from "@/src/ui/TutorialLayer";
import { humanLookOf } from "@/src/game/meta/playerLook";
import { FACES } from "@/src/game/render/sprites";
import { TutorialFinish } from "@/src/ui/TutorialFinish";

// END SEQUENCE (END_SEQ_S, spriteAnim): render-only time between game over and
// the pop-ups / result (the sim is over; nothing steps). A tap skips it.

// Reserve a small edge margin from game swipe input. (The focused back handler
// is the real Android-back protection — not this margin.)
const EDGE_MARGIN = 24;
// TACTICAL ROW (bottom-right, inside the bottom safe area): SMASH + LOB + NET/BACK,
// same size, side by side. Clear of the pause button (top-right) and the
// centred hint/cue pills (which sit ABOVE the row). Swipes that START anywhere
// on the row are ignored.
const KB_RIGHT = 14;
const KB_BOTTOM = 14; // + safe-area bottom inset
const KB_GAP = 10;
const ROW_W = KB_SIZE * 3 + KB_GAP * 2;
const PILL_BASE = KB_BOTTOM + KB_SIZE + 12; // pills start above the row

// Daily: plays of the day's challenge this app session (daily_win "tries").
const dailyPlays: Record<string, number> = {};
const dailyTries = (day: string) => dailyPlays[day] ?? 1;

function buildMatch(p: LaunchParams): { sim: GameSimulation; config: MatchConfig; matchId: string; setup: MatchSetup } {
  const seed = (Math.random() * 1e9) | 0;
  const setup = buildSetup(p, seed, meta.loaded ? meta.doc : null);
  const config = setup.config;
  if (setup.dailyDay) dailyPlays[setup.dailyDay] = (dailyPlays[setup.dailyDay] ?? 0) + 1;
  const sim = new GameSimulation(config);
  gameEvents.matchStart({ mode: setup.mode, careerId: setup.careerId, court: config.court, twist: setup.twist?.name, partner: config.format === "doubles" ? setup.partnerId : "none" });
  crashReporting.setAttribute("mode", setup.mode);
  return { sim, config, matchId: newMatchId(Date.now()), setup };
}

// PAINTED SCOREBOARD: live text inside the court's painted face, placed with
// exactly the court image's scale/offset. Memoised on primitives, so it only
// re-renders when a score / serve / rally value changes (not every frame).
const Scoreboard = memo(function Scoreboard(props: {
  left: number;
  top: number;
  width: number;
  height: number;
  topCode: string;
  topScore: number;
  bottomCode: string;
  bottomScore: number;
  servingTop: boolean;
  serverNumber: number; // 0 = singles (marker only)
  rally: number;
}) {
  const styles = useStyles();
  const row = (code: string, score: number, serving: boolean, testID: string) => (
    <View style={styles.sbRow} testID={testID}>
      <Text style={styles.sbServe}>{serving ? "●" : " "}</Text>
      <Text style={styles.sbCode} numberOfLines={1}>{code}</Text>
      <Text style={styles.sbScore}>{score}</Text>
      <Text style={styles.sbServer}>{serving && props.serverNumber ? props.serverNumber : " "}</Text>
    </View>
  );
  return (
    <View
      style={[styles.sb, { left: props.left, top: props.top, width: props.width, height: props.height }]}
      pointerEvents="none"
      testID="score-display"
    >
      <View style={styles.sbRows}>
        {row(props.topCode, props.topScore, props.servingTop, "score-row-top")}
        {row(props.bottomCode, props.bottomScore, !props.servingTop, "score-row-bottom")}
      </View>
      <View style={styles.sbRally}>
        <Text style={styles.sbRallyLabel}>RALLY</Text>
        <Text style={styles.sbRallyNum} testID="score-rally">{props.rally}</Text>
      </View>
    </View>
  );
});

const PauseButton = memo(function PauseButton(props: { paused: boolean; top: number; onPause: () => void }) {
  const styles = useStyles();
  return (
    <Pressable testID="pause-button" accessibilityLabel={props.paused ? "Resume" : "Pause"} style={[styles.iconBtn, styles.pauseAbs, { top: props.top + 8 }]} onPress={props.onPause} hitSlop={6}>
      <Text style={styles.iconText}>{props.paused ? "▶" : "⏸"}</Text>
    </Pressable>
  );
});

export default function Match() {
  const params = useLocalSearchParams<{ mode?: string; difficulty?: string; singles?: string; careerId?: string; court?: string; from?: string; day?: string }>();
  const [launch, setLaunch] = useState<LaunchParams>(() => ({ mode: params.mode, difficulty: params.difficulty, singles: params.singles, careerId: params.careerId, court: params.court, from: params.from, day: params.day }));
  const router = useRouter();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;

  const [match, setMatch] = useState(() => buildMatch(launch));
  const [outcome, setOutcome] = useState<(MatchOutcome & { goal: string | null; firstClear: boolean; trophyCount: number; nextCareerId: string; nextEnabled: boolean }) | null>(null);
  // Match end: the loop stops once the end sequence is over (seqDone); then
  // the pop-ups (one per moment) and the result card show.
  const [seqDone, setSeqDone] = useState(false);
  const [popIndex, setPopIndex] = useState(0);
  const endT0 = useRef(0);
  const skipSeq = useRef(false);
  const sim = match.sim;
  const config = match.config;
  const matchId = match.matchId;
  const difficulty = match.setup.label;
  const [, setFrame] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showDev, setShowDev] = useState(false);
  const [fps, setFps] = useState(60);
  // null until loaded from storage — the HUD never flashes a placeholder name.
  const [identity, setIdentity] = useState<{ playerName: string; teamName: string } | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  // LOADING COVER: held until the court image has decoded AND a first frame
  // has been drawn; the sim does not run underneath it.
  // Ready is per match: NEXT MATCH / REMATCH shows the cover again and holds
  // the sim until the new court (and sheets) have loaded.
  const [readyId, setReadyId] = useState<string | null>(null);
  const ready = readyId === matchId;
  const readyRef = useRef(false);
  readyRef.current = ready;
  const matchIdRef = useRef(matchId);
  matchIdRef.current = matchId;
  const onCourtReady = useCallback(() => {
    const id = matchIdRef.current;
    requestAnimationFrame(() => setReadyId(id));
  }, []);
  // DEV perf probe (pause/resume diagnosis): renders/s, loop work ms/frame,
  // projector rebuilds, window-size changes.
  const perf = useRef({ renders: 0, rendersPerSec: 0, workMs: 0, projBuilds: 0, sizeChanges: 0, lastW: 0, lastH: 0 });
  perf.current.renders++;
  if (__DEV__) (globalThis as any).__pwPerf = perf.current; // read by the dev pause/resume probe
  if (__DEV__) (globalThis as any).__pwSim = match.sim; // DEV test hook (web QA: force a game over)
  const gameOverRef = useRef(false);
  const loggedRef = useRef(false);
  const armedRef = useRef(false); // one armed swipe per physical gesture
  const gestureT0 = useRef(0); // touch-down time (ms) for the stable speed signal

  // Settings → Vibration, read once per match (never per contact).
  const hapticsOn = useMemo(() => !meta.loaded || meta.doc.settings.haptics, [sim]);
  const humanSlot = useMemo(() => sim.controllers.findIndex((c) => c === "LOCAL_HUMAN"), [sim]);
  // match_end / perf_sample counters (numbers only; one object per match).
  const mstats = useMemo(() => ({ t0: Date.now(), smashes: 0, smashTaps: 0, perf: new PerfCounter(), sent: false, to15: new To15Pill(), to15Text: null as string | null }), [sim]);
  const sendEnd = useCallback(
    (quit: boolean) => {
      if (mstats.sent) return;
      mstats.sent = true;
      gameEvents.matchEnd({ mode: match.setup.mode, careerId: match.setup.careerId, won: !quit && sim.winner === "near", quit, near: sim.score.nearScore, far: sim.score.farScore, seconds: (Date.now() - mstats.t0) / 1000, smashes: mstats.smashes, smashTaps: mstats.smashTaps });
      gameEvents.perfSample(mstats.perf);
    },
    [mstats, sim, match.setup],
  );
  // TUTORIAL (mode "tutorial"): lessons between points; a replay starts all six
  // again and writes no steps. Lesson cards hold the sim like a pause.
  const tut = useMemo(() => {
    if (match.setup.mode !== "tutorial") return null;
    const replay = meta.loaded && meta.doc.tutorial.done;
    return { run: new TutorialRun(replay ? [] : meta.loaded ? meta.doc.tutorial.steps : [], humanSlot), replay, t0: Date.now(), points: 0, cardKey: -1 };
  }, [match.setup.mode, sim, humanSlot]);
  const [tutLines, setTutLines] = useState<string[] | null>(null);
  const [tutDone, setTutDone] = useState<{ coins: number } | null>(null);
  const [tutCurrent, setTutCurrent] = useState<LessonId | null>(null);
  const [tutSteps, setTutSteps] = useState<string[]>([]);
  const talkRef = useRef(false);
  // Smash lesson FREEZE: the screen stops stepping the sim (no engine change)
  // the first time per point the SMASH cue shows; a tap on SMASH resumes.
  const freezeRef = useRef(false);
  const [frozen, setFrozen] = useState(false);
  const [tutBubble, setTutBubble] = useState<string | null>(null);
  useEffect(() => {
    if (!tut) return;
    setTutSteps([...tut.run.steps]);
    tutorialEvents.started((launch.from as TutorialFrom) ?? "home", tut.replay);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tut]);
  const finishTutorial = useCallback(() => {
    if (!tut) return;
    talkRef.current = true; // the sim stops for good
    const coins = meta.loaded ? meta.tutorialComplete(Date.now(), tut.replay ? [] : [...LESSON_IDS]) : 0;
    tutorialEvents.completed(Math.round((Date.now() - tut.t0) / 1000), tut.replay);
    setTutDone({ coins });
  }, [tut]);
  // Sprite animation state for the near pair: one preallocated animator per match.
  const spriteAnim = useMemo(() => new NearSpriteAnimator(), [sim]);
  const farAnim = useMemo(() => new FarSpriteAnimator(), [sim]);
  const [spritesOn, setSpritesOn] = useState(true); // DEV A/B switch (pause menu)
  // R12: you are your chosen body in your shirt colour (read once per match).
  const humanLook = useMemo(() => humanLookOf(meta.loaded ? meta.doc.player : null), [sim]);
  const spriteProps = useMemo(
    () => ({ anim: spriteAnim, farAnim, partnerId: match.setup.partnerId, rivalLooks: match.setup.rivalLooks, humanSlot, on: spritesOn, playerLook: humanLook, courtside: match.setup.careerId === CAREER_MATCH_IDS[QT_COURTSIDE_MATCH - 1] }),
    [spriteAnim, farAnim, match.setup.partnerId, match.setup.rivalLooks, humanSlot, spritesOn, humanLook, match.setup.careerId],
  );
  const projector = useMemo(() => {
    perf.current.projBuilds++;
    return makeProjector(width, height);
  }, [width, height]);
  // Live scoreboard rect = the court's text area through the SAME scale/offset
  // as the court image (computed once per size/court, never per frame).
  const sbRect = useMemo(() => {
    const a = courtVisual(config.court).scoreArea;
    const s = projector.scale;
    return { left: projector.offsetX + a.x0 * s, top: projector.offsetY + a.y0 * s, width: (a.x1 - a.x0) * s, height: (a.y1 - a.y0) * s };
  }, [projector, config.court]);
  const togglePause = useCallback(() => setPaused((p) => !p), []);
  if (perf.current.lastW !== width || perf.current.lastH !== height) {
    if (perf.current.lastW !== 0) perf.current.sizeChanges++;
    perf.current.lastW = width;
    perf.current.lastH = height;
  }

  useEffect(() => {
    let alive = true;
    if (SFX_AVAILABLE && SFX_ENABLED) sfx.preload().then(() => alive && setMuted(sfx.muted));
    getIdentity().then((id) => alive && setIdentity(id));
    return () => {
      alive = false;
      sfx.teardown();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      const onBack = () => {
        if (gameOverRef.current) {
          router.replace("/");
          return true;
        }
        setPaused((p) => !p);
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
      return () => sub.remove();
    }, [router]),
  );

  // Fixed-timestep loop.
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let acc = 0;
    let fpsAcc = 0;
    let fpsCount = 0;
    let renders0 = perf.current.renders;
    let wasIdle = true;
    const loop = (t: number) => {
      const w0 = performance.now();
      if (last === 0) last = t;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      // PAUSED (or still loading): no sim steps AND no React re-render — the
      // frozen frame stays on screen. (Root cause of the post-resume slowdown
      // was a full 60 Hz re-render of the match + overlay while paused.)
      // (__DEV__ A/B switch for the diagnosis: globalThis.__PW_LEGACY_PAUSE
      // restores the old "re-render every frame while paused" behaviour.)
      const legacy = __DEV__ && (globalThis as any).__PW_LEGACY_PAUSE && readyRef.current;
      if (legacy && pausedRef.current) {
        setFrame((f) => (f + 1) % 1000000);
        raf = requestAnimationFrame(loop);
        return;
      }
      const idle = pausedRef.current || !readyRef.current || talkRef.current || freezeRef.current;
      if (idle) {
        if (!wasIdle) setFrame((f) => (f + 1) % 1000000); // one render to show the pause state
        wasIdle = true;
        acc = 0;
        fpsAcc = 0;
        fpsCount = 0;
        raf = requestAnimationFrame(loop);
        return;
      }
      wasIdle = false;
      if (sim.phase !== "game_over") mstats.perf.add(dt);
      fpsAcc += dt;
      fpsCount++;
      if (fpsAcc >= 0.5) {
        setFps(Math.round(fpsCount / fpsAcc));
        perf.current.rendersPerSec = Math.round((perf.current.renders - renders0) / fpsAcc);
        renders0 = perf.current.renders;
        fpsAcc = 0;
        fpsCount = 0;
      }
      if (sim.phase === "game_over" && loggedRef.current) {
        // Sim is over: render the end sequence only, then stop the loop.
        const e = (performance.now() - endT0.current) / 1000;
        spriteAnim.update(sim, skipSeq.current ? END_SEQ_S : e);
        farAnim.update(sim, skipSeq.current ? END_SEQ_S : e);
        if (e >= END_SEQ_S || skipSeq.current) {
          setSeqDone(true);
          setFrame((f) => (f + 1) % 1000000);
          return;
        }
        setFrame((f) => (f + 1) % 1000000);
        raf = requestAnimationFrame(loop);
        return;
      }
      acc += dt;
      let guard = 0;
      while (acc >= MATCH.FIXED_DT && guard++ < 5) {
        sim.step();
        acc -= MATCH.FIXED_DT;
      }
      // One sound per real contact (mishits included) + one per real bounce.
      for (const ev of sim.consumeContactEvents()) {
        sfx.playForContact(ev);
        spriteAnim.onContact(ev, sim);
        if (tut) tut.run.onContact(ev, sim);
        if (ev.slot === humanSlot && ev.shotType === "smash" && !ev.miss) mstats.smashes++;
        if (tut && ev.slot === humanSlot) setTutBubble(null);
        farAnim.onContact(ev, sim);
        if (ev.slot === humanSlot && hapticsOn && Platform.OS !== "web") {
          Haptics.impactAsync(
            ev.power > 0.55 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
          ).catch(() => {});
        }
      }
      for (const ev of sim.consumeBounceEvents()) sfx.playForBounce(ev);
      if (tut) {
        tut.run.onFrame(sim);
        if (tut.run.freezeDue(sim)) {
          freezeRef.current = true;
          setFrozen(true);
          setTutBubble(SMASH_FREEZE_LINE);
        }
        if (sim.stats.pointsPlayed !== tut.points) {
          // Point over: tick (the only storage write, between points).
          tut.points = sim.stats.pointsPlayed;
          setTutBubble(null);
          const tick = tut.run.onPointEnd(sim);
          if (tick) {
            if (!tut.replay && meta.loaded) meta.tutorialTick(tick.id);
            tutorialEvents.lesson(tick.id, tick.chances, tick.auto);
            setTutSteps([...tut.run.steps]);
          }
          if (tut.run.finished) finishTutorial();
        } else if (sim.phase === "waiting_serve" && tut.cardKey !== sim.stats.pointsPlayed) {
          tut.cardKey = sim.stats.pointsPlayed;
          const lines = tut.run.cardFor(sim);
          setTutCurrent(tut.run.current);
          if (lines) {
            talkRef.current = true;
            setTutLines(lines);
          }
        }
      }
      const to15 = mstats.to15.update(sim);
      if (to15 !== mstats.to15Text) mstats.to15Text = to15;
      if (sim.phase !== "game_over") {
        spriteAnim.update(sim, -1);
        farAnim.update(sim, -1);
      }

      if (sim.phase === "game_over" && !loggedRef.current && tut) {
        loggedRef.current = true;
        endT0.current = performance.now();
        sendEnd(false);
        finishTutorial();
      } else if (sim.phase === "game_over" && !loggedRef.current) {
        loggedRef.current = true;
        endT0.current = performance.now();
        logMatchResult(config, sim);
        // Match end: the only meta save point for a match (idempotent by
        // matchId). Quitting / app-kill before this point grants nothing.
        const setup = match.setup;
        const won = sim.winner === "near";
        const firstClear = setup.mode === "career" && meta.loaded && !meta.doc.career.cleared.includes(setup.careerId ?? "");
        initMeta().then(() => {
          const o = meta.completeMatch({ matchId, kind: setup.mode as Exclude<typeof setup.mode, "tutorial">, won, dailyDay: setup.dailyDay, careerMatchId: setup.careerId, partnerId: config.format === "doubles" ? setup.partnerId : undefined, singles: config.format !== "doubles", court: config.court, score: `${sim.score.nearScore}–${sim.score.farScore}` }, Date.now());
          const d = meta.doc;
          const goal = setup.mode === "career" ? nextGoal(d, won ? undefined : { careerMatchId: setup.careerId ?? "" }) : null;
          setOutcome({ ...o, goal, firstClear, trophyCount: trophiesWon(d).length, nextCareerId: d.career.nextMatchId, nextEnabled: careerMatch(d.career.nextMatchId).enabled });
          if (firstClear && won && setup.careerId) gameEvents.careerCleared(setup.careerId, o.tries ?? 1);
          if (setup.mode === "daily" && won) gameEvents.dailyWin(setup.twist?.name ?? "", dailyTries(setup.dailyDay ?? ""), !!o.dailyFirst);
        });
        sendEnd(false);
      }
      setFrame((f) => (f + 1) % 1000000);
      perf.current.workMs = perf.current.workMs * 0.9 + (performance.now() - w0) * 0.1;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sim, config, difficulty, humanSlot, hapticsOn, matchId, match.setup, spriteAnim, farAnim, tut, finishTutorial, mstats, sendEnd]);

  // ---- Input: arm on finger-DOWN once past threshold, refresh while held ----
  // speed = average px/s since touch-down with a clamped minimum elapsed time
  // (stable; a tiny instant flick can't read as fast), capped.
  const toInput = useCallback((tx: number, ty: number) => {
    const len = Math.hypot(tx, ty);
    const elapsed = Math.max(INPUT.SPEED_MIN_ELAPSED, (Date.now() - gestureT0.current) / 1000);
    const speed = Math.min(INPUT.SPEED_CAP, len / elapsed);
    return { dx: tx, dy: ty, power: Math.min(1, len / INPUT.POWER_MAX_PX), tap: len < INPUT.MIN_SWIPE, len, speed };
  }, []);

  // A swipe that starts anywhere on the tactical row is not a game swipe.
  const onKitchenBtn = useCallback(
    (x: number, y: number) =>
      x >= width - KB_RIGHT - ROW_W - 8 && y >= height - insets.bottom - KB_BOTTOM - KB_SIZE - 8 && y <= height - insets.bottom - KB_BOTTOM + 8,
    [width, height, insets.bottom],
  );
  const onGestureBegin = useCallback(() => {
    gestureT0.current = Date.now();
  }, []);

  const onGestureUpdate = useCallback(
    (tx: number, ty: number, startX: number, startY: number) => {
      if (startX < EDGE_MARGIN || startX > width - EDGE_MARGIN) return;
      if (onKitchenBtn(startX, startY)) return;
      const i = toInput(tx, ty);
      if (i.len < INPUT.MIN_SWIPE) return; // not yet a clear swipe
      if (!armedRef.current) {
        armedRef.current = true;
        sim.armSwipe(i);
      } else {
        sim.updateArmedSwipe(i);
      }
    },
    [sim, width, toInput, onKitchenBtn],
  );

  const onGestureEnd = useCallback(
    (tx: number, ty: number, startX: number, startY: number) => {
      const i = toInput(tx, ty);
      if (armedRef.current) {
        sim.releaseSwipe(i); // finalise the armed snapshot (or no-op if consumed)
      } else if (startX >= EDGE_MARGIN && startX <= width - EDGE_MARGIN && !onKitchenBtn(startX, startY)) {
        sim.submitSwipe(i); // a tap / short swipe (serve release / no-op)
      }
      armedRef.current = false;
    },
    [sim, width, toInput, onKitchenBtn],
  );

  const resetArmed = useCallback(() => {
    armedRef.current = false;
  }, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        // A tutorial lesson line is showing: let the full-screen tap area take every touch.
        .enabled(tutLines === null)
        .minDistance(0)
        .onBegin(() => {
          runOnJS(onGestureBegin)();
        })
        .onUpdate((e) => {
          runOnJS(onGestureUpdate)(e.translationX, e.translationY, e.x - e.translationX, e.y - e.translationY);
        })
        .onEnd((e) => {
          runOnJS(onGestureEnd)(e.translationX, e.translationY, e.x - e.translationX, e.y - e.translationY);
        })
        .onFinalize(() => {
          runOnJS(resetArmed)();
        }),
    [onGestureUpdate, onGestureEnd, resetArmed, onGestureBegin, tutLines],
  );

  const resetEnd = () => {
    setOutcome(null);
    setSeqDone(false);
    setPopIndex(0);
    skipSeq.current = false;
  };
  const rematch = () => {
    analytics.track("rematch_selected", { difficulty });
    loggedRef.current = false;
    armedRef.current = false;
    resetEnd();
    setMatch(buildMatch(launch));
    setPaused(false);
  };
  // Career match → the next open Career match, built from its config.
  // When NEXT MATCH is offered, warm the next court into memory (errors ignored).
  const nextCourt = outcome && match.setup.mode === "career" && sim.winner === "near" && outcome.nextEnabled ? careerMatch(outcome.nextCareerId).court ?? undefined : undefined;
  useEffect(() => {
    if (!nextCourt) return;
    try {
      const uri = RNImage.resolveAssetSource(courtVisual(nextCourt).image)?.uri;
      if (uri) Image.prefetch([uri], "memory-disk").catch(() => {});
    } catch {
      // resolveAssetSource unavailable (web): the court decodes on mount.
    }
    // The next match's two rival sheets, so they are ready (and kept on eviction).
    if (outcome?.nextCareerId && meta.loaded) sheetPrefetch.run?.(buildSetup({ mode: "career", careerId: outcome.nextCareerId }, 0, meta.doc).rivalLooks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextCourt]);
  const nextMatch = () => {
    if (!outcome?.nextCareerId) return;
    // First play of the next match: the Match talk first (as the Career screen's PLAY).
    if (meta.loaded && showTalk(meta.doc.career, outcome.nextCareerId)) {
      router.replace({ pathname: "/talk", params: { careerId: outcome.nextCareerId } });
      return;
    }
    const l: LaunchParams = { mode: "career", careerId: outcome.nextCareerId };
    loggedRef.current = false;
    armedRef.current = false;
    resetEnd();
    setLaunch(l);
    setMatch(buildMatch(l));
    setPaused(false);
  };
  // Re-assert immersive mode on resume (a system-bar reveal during pause is
  // otherwise never re-hidden, leaving a resized window behind the game).
  useEffect(() => {
    if (!paused && Platform.OS === "android") NavigationBar.setVisibilityAsync("hidden").catch(() => {});
  }, [paused]);
  // Back to the destination the match was launched from (bottom of the stack).
  const goMenu = () => (router.canDismiss() ? router.dismissAll() : router.replace("/"));
  // Leave from the pause menu / Skip: match_end with quit 1 (once per match).
  const quitMatch = () => {
    if (!gameOverRef.current) sendEnd(true);
    goMenu();
  };
  const leaveTutorial = () => {
    if (tut) tutorialEvents.left(tut.run.steps.length);
    quitMatch();
  };
  const tutorialNext = () => {
    if (meta.loaded && !meta.doc.career.cleared.includes(careerMatch(undefined).id)) {
      const id = careerMatch(undefined).id;
      if (showTalk(meta.doc.career, id)) router.replace({ pathname: "/talk", params: { careerId: id } });
      else router.replace({ pathname: "/match", params: { mode: "career", careerId: id } });
    } else goMenu();
  };
  const toggleKitchen = useCallback(() => {
    if (!pausedRef.current) sim.toggleKitchenMode();
  }, [sim]);
  const toggleLob = useCallback(() => {
    if (!pausedRef.current && !freezeRef.current) sim.toggleLob();
  }, [sim]);
  const toggleSmash = useCallback(() => {
    if (pausedRef.current) return;
    mstats.smashTaps++;
    if (!sim.toggleSmash()) return;
    if (hapticsOn && Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (freezeRef.current) {
      freezeRef.current = false;
      setFrozen(false);
      setTutBubble(SMASH_ARMED_LINE);
    }
  }, [sim, mstats, hapticsOn]);
  const toggleMute = () => sfx.toggleMuted().then(setMuted);

  const gameOver = sim.phase === "game_over";
  gameOverRef.current = gameOver;
  const nearWon = sim.winner === "near";
  // QT after a first-clear win of Match 10 (result screen) / Match 12 (with the signing card).
  const afterTalk = outcome?.firstClear && nearWon && match.setup.careerId ? AFTER_WIN_TALK[careerMatch(match.setup.careerId).number]?.text ?? null : null;
  const letBounceCue = !paused && !gameOver && sim.humanMustLetBounce();
  const smashCue = !paused && !gameOver && !letBounceCue ? sim.humanSmashCuePhase() : null;
  const dinkCue = !paused && !gameOver && !letBounceCue && !smashCue && sim.humanInDinkRange();
  // Right after MY lob: pulse "BACK ▼" (a hint only — no automatic retreat).
  const lobBackPulse =
    !paused && !gameOver && sim.kitchenMode === "hold" && sim.lastHumanShot?.type === "lob" && sim.time - sim.lastHumanShot.time < 1.4
      ? Math.floor(sim.time * 5) % 2 === 0
      : false;
  // FAULT LABEL: 1.2 s (sim time, so it freezes while paused) after each point
  // end; display only. lastPoint.time is set by the one point-ending path.
  // With the rule hint (my team's fault, first 3 per type this session): 2.0 s.
  const sincePoint = sim.time - sim.lastPoint.time;
  const faultCandidate = !paused && !gameOver && sincePoint < FAULT_HINT_SECONDS ? faultLabelFor(sim.lastFault, sim.players[humanSlot]?.team ?? "near") : null;
  const faultHint = faultCandidate ? showHintForPoint(faultCandidate, sim.lastFault?.reason, sim.lastPoint.time) : false;
  const faultLabel = faultCandidate && sincePoint < (faultHint ? FAULT_HINT_SECONDS : FAULT_LABEL_SECONDS) ? faultCandidate : null;
  // TWIST pill: until the first serve of the match is struck (display only).
  const twist = match.setup.twist;
  const twistPill = twist && ready && !paused && !gameOver && sim.phase === "waiting_serve" && sim.stats.pointsPlayed === 0 ? `${twist.name.toUpperCase()} — ${twist.line}` : null;
  const shotLabel =
    !paused && !gameOver && sim.lastHumanShot && sim.time - sim.lastHumanShot.time < 1
      ? sim.lastHumanShot.type.toUpperCase()
      : null;
  const doubles = config.format === "doubles";
  // Scoreboard: team code from the player's team name; never equal to the rival's.
  const myCode = useMemo(() => (identity ? teamCode(identity.teamName, match.setup.rivalCode) : "YOU"), [identity, match.setup.rivalCode]);
  const serveHint = sim.humanIsServer()
    ? "Your serve — swipe up to serve"
    : sim.phase === "waiting_serve"
      ? "Get ready…"
      : sim.humanCanHit()
        ? "Swipe to hit!"
        : "";

  if (landscape) {
    return (
      <View style={styles.rotate} testID="rotate-overlay">
        <Stack.Screen options={{ gestureEnabled: false }} />
        <Text style={styles.rotateEmoji}>📱↻</Text>
        <Text style={styles.rotateText}>Please rotate your phone to portrait</Text>
      </View>
    );
  }

  return (
    <View style={styles.root} testID="match-screen">
      <Stack.Screen options={{ gestureEnabled: false }} />
      <Fullscreen />
      <GestureDetector gesture={pan}>
        <View style={styles.canvasWrap}>
          <CourtRenderer sim={sim} projector={projector} width={width} height={height} frame={0} court={config.court} onReady={onCourtReady} sprites={spriteProps} matchKey={matchId} />
        </View>
      </GestureDetector>

      <Scoreboard
        left={sbRect.left}
        top={sbRect.top}
        width={sbRect.width}
        height={sbRect.height}
        topCode={myCode}
        topScore={sim.score.nearScore}
        bottomCode={match.setup.rivalCode}
        bottomScore={sim.score.farScore}
        servingTop={sim.score.servingTeam === "near"}
        serverNumber={doubles ? sim.score.serverNumber : 0}
        rally={sim.stats.rallyCount}
      />
      <PauseButton paused={paused} top={insets.top} onPause={togglePause} />

      {!gameOver && (
        <View style={[styles.tacticalRow, { bottom: insets.bottom + KB_BOTTOM }]} testID="tactical-row">
          <SmashButton state={sim.smashArmed ? "armed" : !paused && sim.smashButtonCue() !== null ? "cue" : "off"} onPress={toggleSmash} />
          <LobButton armed={sim.lobArmed} onPress={toggleLob} />
          <KitchenButton
            mode={sim.kitchenMode ?? "hold"}
            cooldown={Math.ceil((sim.kitchenCooldownLeft() / KITCHEN.BUTTON_COOLDOWN) * 10) / 10}
            pulse={lobBackPulse}
            onPress={toggleKitchen}
          />
        </View>
      )}

      {letBounceCue && (
        <View style={[styles.bounceCue, { bottom: insets.bottom + PILL_BASE + 50 }]} pointerEvents="none" testID="let-it-bounce-cue">
          <Text style={styles.bounceCueText}>LET IT BOUNCE</Text>
        </View>
      )}
      {dinkCue && (
        <View style={[styles.dinkCue, { bottom: insets.bottom + PILL_BASE + 50 }]} pointerEvents="none">
          <Text style={styles.dinkCueText}>Dink range — short swipe</Text>
        </View>
      )}
      {smashCue && (
        <View
          style={[styles.smashCue, smashCue === "ready" && styles.smashReady, { bottom: insets.bottom + PILL_BASE + 50 }]}
          pointerEvents="none"
          testID={smashCue === "ready" ? "smash-ready-cue" : "smash-cue"}
        >
          <Text style={styles.smashCueText}>{smashCue === "ready" ? "HIGH BALL — GET READY" : "SMASH"}</Text>
        </View>
      )}
      {faultLabel && (
        <View
          style={[styles.bounceCue, faultLabel.mine ? styles.faultMine : styles.faultRivals, { bottom: insets.bottom + PILL_BASE + 50 }]}
          pointerEvents="none"
          testID="fault-label"
        >
          <Text style={[styles.bounceCueText, { textAlign: "center" }]}>{faultLabel.text}</Text>
          {faultHint && faultLabel.hint ? <Text style={styles.faultHintText} numberOfLines={1} testID="fault-hint">{faultLabel.hint}</Text> : null}
        </View>
      )}
      {mstats.to15Text && !paused && !faultLabel && (
        <View style={[styles.bounceCue, styles.faultRivals, { bottom: insets.bottom + PILL_BASE + 50 }]} pointerEvents="none" testID="to15-pill">
          <Text style={[styles.bounceCueText, { textAlign: "center" }]}>{mstats.to15Text}</Text>
        </View>
      )}
      {twistPill && !faultLabel && (
        <View style={[styles.bounceCue, styles.faultRivals, { bottom: insets.bottom + PILL_BASE + 50, maxWidth: width - 32 }]} pointerEvents="none" testID="twist-pill">
          <Text style={[styles.bounceCueText, { textAlign: "center" }]}>{twistPill}</Text>
        </View>
      )}
      {shotLabel && (
        <View style={[styles.shotLabel, { bottom: insets.bottom + PILL_BASE + 84 }]} pointerEvents="none">
          <Text style={styles.shotLabelText}>{shotLabel}</Text>
        </View>
      )}
      {serveHint ? (
        <View style={[styles.hint, { bottom: insets.bottom + PILL_BASE }]} pointerEvents="none">
          <Text style={styles.hintText}>{serveHint}</Text>
        </View>
      ) : null}

      {/* Dev stats + input trace — only behind an explicit toggle. */}
      {__DEV__ && (
        <Pressable testID="dev-toggle" onPress={() => setShowDev((s) => !s)} style={[styles.devToggle, { top: insets.top + 60 }]}>
          <Text style={styles.devToggleText}>{showDev ? "DEV ✕" : "DEV"}</Text>
        </Pressable>
      )}
      {__DEV__ && showDev && (
        <View style={[styles.debug, { top: insets.top + 90 }]} pointerEvents="none">
          <Text style={styles.debugText}>
            {fps} fps · {sim.phase} · z{sim.ball.z.toFixed(1)} · sfx {sfx.ready ? "rdy" : "…"} {sfx.lastLatencyMs.toFixed(1)}ms · snd{sfx.playedCount}
          </Text>
          <Text style={styles.debugText} testID="sprite-status">{spriteLoadStatus.text}</Text>
          <Text style={styles.debugText} testID="court-status">{courtLoadStatus.text}</Text>
          <Text style={styles.debugText} testID="face-status">{portraitLoadStatus.text}</Text>
          <Text style={styles.debugText} testID="perf-probe">
            renders/s {perf.current.rendersPerSec} · work {perf.current.workMs.toFixed(1)}ms · proj {perf.current.projBuilds} · resize {perf.current.sizeChanges} · {width}x{height}
          </Text>
          {sim
            .getInputTrace()
            .slice(-4)
            .map((e, i) => (
              <Text key={i} style={styles.traceText}>
                {e.time.toFixed(2)} {e.kind} dx{e.dx.toFixed(0)} dy{e.dy.toFixed(0)} p{e.power.toFixed(2)} lh{e.lastHitBy ?? "-"}
              </Text>
            ))}
        </View>
      )}

      {tut && ready && !tutDone ? (
        <TutorialLayer
          done={tutSteps}
          current={tutCurrent}
          chipsTop={sbRect.top + sbRect.height + 8}
          top={insets.top}
          bottom={insets.bottom + 16}
          lines={tutLines}
          partnerId={match.setup.partnerId}
          onLinesDone={() => {
            talkRef.current = false;
            setTutLines(null);
          }}
          onSkip={leaveTutorial}
        />
      ) : null}
      {frozen && !tutDone ? (
        <>
          <Pressable style={styles.freezeDim} testID="tutorial-freeze" onPress={() => {}} accessibilityLabel="Tap SMASH" />
          <View style={[styles.freezeSmash, { bottom: insets.bottom + KB_BOTTOM, right: KB_RIGHT + 2 * (KB_SIZE + KB_GAP) }]}>
            <SmashButton state="cue" spotlight onPress={toggleSmash} />
          </View>
          <PauseButton paused={paused} top={insets.top} onPause={togglePause} />
        </>
      ) : null}
      {tutBubble && !tutDone && !paused ? (
        <View style={[styles.tutBubble, { bottom: insets.bottom + KB_BOTTOM + KB_SIZE + 24 }]} pointerEvents="none" testID="tutorial-bubble">
          <Text style={styles.tutBubbleText}>{tutBubble}</Text>
        </View>
      ) : null}
      {tutDone ? (
        <TutorialFinish
          partnerId={match.setup.partnerId}
          coins={tutDone.coins}
          button={meta.loaded && !meta.doc.career.cleared.includes(careerMatch(undefined).id) ? "BEGIN CAREER" : "CONTINUE"}
          onPress={tutorialNext}
          onHome={meta.loaded && !meta.doc.career.cleared.includes(careerMatch(undefined).id) ? goMenu : undefined}
        />
      ) : null}
      {!ready && (
        <View style={styles.loadingCover} testID="loading-cover">
          <Text style={styles.loadingTitle}>PICKLE-BALLERS</Text>
          <ActivityIndicator color="#FBF6E9" style={{ marginTop: 16 }} />
        </View>
      )}

      {paused && !gameOver && (
        <View style={[styles.modalWrap, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]} testID="pause-overlay">
          <View style={styles.pauseModal}>
            <Text style={styles.modalTitle}>Paused</Text>
            <Pressable testID="resume-button" style={styles.primaryBtn} onPress={() => setPaused(false)}>
              <Text style={styles.primaryText}>Resume</Text>
            </Pressable>
            {SFX_ENABLED && (
              <Pressable testID="mute-button" style={styles.pauseSecondaryBtn} onPress={toggleMute}>
                <Text style={styles.secondaryText}>Sound: {muted ? "Off" : "On"}</Text>
              </Pressable>
            )}
            {tut ? (
              <Pressable testID="leave-tutorial-button" style={styles.pauseSecondaryBtn} onPress={leaveTutorial}>
                <Text style={styles.secondaryText}>Leave tutorial</Text>
              </Pressable>
            ) : null}
            {__DEV__ && !tut && (
              <Pressable testID="sprites-toggle" style={styles.pauseSecondaryBtn} onPress={() => setSpritesOn((v) => !v)}>
                <Text style={styles.secondaryText}>Sprites: {spritesOn ? "On" : "Off"}</Text>
              </Pressable>
            )}
            {!tut ? (
              <>
                <Pressable testID="restart-button" style={styles.pauseSecondaryBtn} onPress={rematch}>
                  <Text style={styles.secondaryText}>Restart</Text>
                </Pressable>
                <Pressable testID="quit-button" style={styles.pauseSecondaryBtn} onPress={quitMatch}>
                  <Text style={styles.secondaryText}>Quit to Menu</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      )}

      {gameOver && !seqDone && (
        <Pressable style={styles.skipLayer} onPress={() => (skipSeq.current = true)} testID="end-sequence-skip" accessibilityLabel="Skip" />
      )}
      {gameOver && seqDone && afterTalk ? (
        <View style={[styles.qtBubble, { top: insets.top + 8 }]} pointerEvents="none" testID="qt-after-talk">
          <Image source={FACES.face_qt} style={styles.qtFace} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.qtName}>QT</Text>
            <Text style={styles.qtText}>{afterTalk}</Text>
          </View>
        </View>
      ) : null}
      {gameOver && seqDone && outcome && popIndex < outcome.moments.length && (
        <Celebration
          moments={outcome.moments}
          index={popIndex}
          onContinue={() => setPopIndex((i) => i + 1)}
          onSign={(id) => {
            if (router.canDismiss()) router.dismissAll();
            router.replace({ pathname: "/team", params: { highlight: id } });
          }}
        />
      )}
      {gameOver && seqDone && (!outcome || popIndex >= outcome.moments.length) && (
        <View style={[styles.modalWrap, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]} testID="result-overlay">
          <ResultCard
            won={nearWon}
            title={resultTitle(match.setup.mode, nearWon)}
            score={`${sim.score.nearScore} – ${sim.score.farScore}`}
            sub={`${myCode} vs ${match.setup.rivalCode} · ${stageLabel(match.setup.mode, match.setup.careerId, difficulty)}`}
            stats={{ longest: sim.stats.longestRally, rallies: sim.stats.totalRallies, dinks: sim.stats.myDinks }}
            loading={!outcome}
            coins={outcome?.coins}
            fans={outcome?.fans}
            partner={outcome?.partner ? partnerRow(outcome.partner, outcome.nextCareerId) : undefined}
            chips={(outcome?.moments ?? []).map(momentChip)}
            lines={outcome?.capped ? outcome.lines : match.setup.mode === "daily" && nearWon && outcome && !outcome.dailyFirst ? ["Daily done for today"] : []}
            next={outcome?.goal}
            buttons={resultButtons()}
          />
        </View>
      )}
    </View>
  );

  function resultButtons(): ResultButton[] {
    const mode = match.setup.mode;
    const share: ResultButton = {
      label: "Share",
      testID: "share-button",
      kind: "share",
      onPress: () => {
        gameEvents.share("result");
        const cm = careerMatch(match.setup.careerId);
        const message = shareMessage({
          mode,
          score: `${sim.score.nearScore}–${sim.score.farScore}`,
          rival: match.setup.rivalName,
          court: COURT_NAMES[config.court as CourtId] ?? "",
          partner: PARTNERS[match.setup.partnerId as PartnerId]?.name ?? "",
          rivalPoints: sim.score.farScore,
          careerNumber: cm.number,
          stageFinalFirstClear: mode === "career" && cm.round === "FINAL" && !!outcome?.firstClear,
          stageName: STAGE_NAMES[cm.stageKey],
          trophyCount: outcome?.trophyCount,
        });
        Share.share({ message }).catch(() => {});
      },
    };
    const btn = (label: string, testID: string, onPress: () => void, kind: ResultButton["kind"] = "secondary"): ResultButton => ({ label, testID, onPress, kind });
    if (mode === "career") {
      if (!nearWon) return [btn("CAREER", "menu-button", goMenu), btn("TRY AGAIN", "try-again-button", rematch, "primary")];
      if (!outcome?.nextEnabled) return [btn("BACK TO CAREER", "back-career-button", goMenu, "primary"), share];
      return [btn("CAREER", "menu-button", goMenu), btn("NEXT MATCH", "next-match-button", nextMatch, "primary"), share];
    }
    if (mode === "daily") return nearWon ? [btn("HOME", "menu-button", goMenu, "primary")] : [btn("HOME", "menu-button", goMenu), btn("TRY AGAIN", "try-again-button", rematch, "primary")];
    if (mode === "quick") return [btn("HOME", "menu-button", goMenu), btn("REMATCH", "rematch-button", rematch, "primary"), ...(nearWon ? [share] : [])];
    return [btn("BACK", "menu-button", goMenu), btn("PLAY AGAIN", "play-again-button", rematch, "primary")];
  }
}

function resultTitle(mode: string, won: boolean): string {
  if (mode === "training") return "SESSION COMPLETE";
  if (mode === "scrimmage") return "SCRIMMAGE COMPLETE";
  return won ? "VICTORY" : "DEFEAT";
}

function stageLabel(mode: string, careerId: string | undefined, difficulty: string): string {
  if (mode === "career") return careerMatchLabel(careerMatch(careerId));
  if (mode === "training") return "Training";
  if (mode === "scrimmage") return "Scrimmage";
  if (mode === "daily") return "Daily challenge";
  return `Quick Play · ${difficulty}`;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function partnerRow(pd: NonNullable<MatchOutcome["partner"]>, nextMatchId: string): ResultPartner {
  const p = PARTNERS[pd.id as PartnerId];
  const g = pd.growthAfter - pd.growthBefore;
  const c = pd.chemAfter - pd.chemBefore;
  const lb = levelView(pd.growthBefore, nextMatchId);
  const la = levelView(pd.growthAfter, nextMatchId);
  const up = la.level > lb.level;
  return {
    id: pd.id,
    name: p?.name ?? pd.id,
    color: p?.color ?? "#2E7D4F",
    level: `LV ${la.level}`,
    lvUp: up ? `LV UP · Lv ${la.level}` : undefined,
    gain: [`+${fmt(g)} Growth`, `+${fmt(c)} Chemistry`].join(" · "),
    growth: { from: up ? 0 : lb.frac, to: la.frac, text: la.text, max: la.max },
    chem: { from: pd.chemBefore / 100, to: pd.chemAfter / 100, text: `${fmt(pd.chemAfter)} / 100` },
  };
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surfaceInverse },
  canvasWrap: { ...abs() },
  iconBtn: { backgroundColor: "rgba(46,61,42,0.72)", width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  pauseAbs: { position: "absolute", right: 12 },
  iconText: { color: c.onSurfaceInverse, fontSize: 18 },
  // Painted scoreboard text: dark ink on the cream face.
  sb: { position: "absolute", flexDirection: "row", alignItems: "stretch" },
  sbRows: { flex: 1, justifyContent: "space-evenly" },
  sbRow: { flexDirection: "row", alignItems: "center" },
  sbServe: { color: "#C9483B", fontSize: 11, width: 14, textAlign: "center" },
  sbCode: { color: "#1F2A22", fontSize: 14, fontWeight: "800", letterSpacing: 1, width: 44 },
  sbScore: { color: "#1F2A22", fontSize: 20, fontWeight: "900", minWidth: 26, textAlign: "right", fontVariant: ["tabular-nums"] },
  sbServer: { color: "#1F2A22", fontSize: 12, fontWeight: "800", width: 16, textAlign: "center" },
  sbRally: { width: 46, borderLeftWidth: 1, borderLeftColor: "rgba(31,42,34,0.35)", alignItems: "center", justifyContent: "center" },
  sbRallyLabel: { color: "#1F2A22", fontSize: 9, fontWeight: "800", letterSpacing: 1, opacity: 0.8 },
  sbRallyNum: { color: "#1F2A22", fontSize: 18, fontWeight: "900", fontVariant: ["tabular-nums"] },
  dinkCue: { position: "absolute", alignSelf: "center", backgroundColor: "rgba(197,160,40,0.9)", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  dinkCueText: { color: "#1c2417", fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },
  bounceCue: { position: "absolute", alignSelf: "center", backgroundColor: "rgba(20,26,18,0.62)", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1, borderColor: "rgba(197,160,40,0.8)" },
  bounceCueText: { color: c.accentGold, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  faultHintText: { color: "#FBF4E2", fontSize: 12, fontWeight: "700", textAlign: "center", marginTop: 1 },
  faultMine: { borderColor: "rgba(214,72,60,0.95)", borderWidth: 1.5 },
  faultRivals: { borderColor: "rgba(197,160,40,0.95)", borderWidth: 1.5 },
  shotLabel: { position: "absolute", alignSelf: "center", backgroundColor: "rgba(20,26,18,0.6)", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  shotLabelText: { color: c.accentGold, fontSize: 12, fontWeight: "800", letterSpacing: 2 },
  hint: { position: "absolute", alignSelf: "center", backgroundColor: "rgba(46,61,42,0.78)", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9 },
  hintText: { color: c.onSurfaceInverse, fontSize: 14, fontWeight: "600" },
  devToggle: { position: "absolute", left: 12, backgroundColor: "rgba(0,0,0,0.45)", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  devToggleText: { color: "#9fe", fontSize: 10, fontWeight: "700" },
  debug: { position: "absolute", left: 12, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, maxWidth: 260 },
  debugText: { color: "#fff", fontSize: 10, fontFamily: "monospace" as any },
  traceText: { color: "#9fe", fontSize: 9, fontFamily: "monospace" as any },
  modalWrap: { ...abs(), backgroundColor: "rgba(20,26,18,0.72)", alignItems: "center", justifyContent: "center", padding: 24 },
  modal: { backgroundColor: c.surface, borderRadius: 24, paddingVertical: 18, paddingHorizontal: 20, width: "100%", maxWidth: 380, alignItems: "center" },
  pauseModal: { backgroundColor: c.surface, borderRadius: 24, paddingVertical: 20, paddingHorizontal: 20, width: "100%", maxWidth: 360, alignItems: "center", gap: 10 },
  pauseSecondaryBtn: { backgroundColor: c.surfaceSecondary, borderRadius: 16, paddingVertical: 14, width: "100%", alignItems: "center", borderWidth: 1, borderColor: c.border },
  resultKicker: { color: c.accentGold, fontSize: 24, fontWeight: "900", letterSpacing: 3 },
  defeatKicker: { color: "#8A3A2E" },
  modalTitle: { color: c.onSurface, fontSize: 24, fontWeight: "800", marginTop: 4 },
  teamName: { color: c.muted, fontSize: 13, fontWeight: "700", marginTop: 2, maxWidth: "100%", textAlign: "center" },
  finalScore: { color: c.brandPrimary, fontSize: 24, fontWeight: "900", marginTop: 2, fontVariant: ["tabular-nums"] },
  rewardBox: { alignSelf: "stretch", backgroundColor: c.surfaceSecondary, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginTop: 10, gap: 3, minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: c.border },
  rewardLine: { color: c.onSurface, fontSize: 15, fontWeight: "800", textAlign: "center" },
  rewardMuted: { color: c.muted, fontWeight: "700" },
  eventLine: { color: "#1E4D33", fontSize: 14, fontWeight: "700", textAlign: "center" },
  goalLine: { color: c.muted, fontSize: 13, fontWeight: "700", textAlign: "center", marginTop: 4 },
  statsRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 14, marginVertical: 8 },
  stat: { alignItems: "center", minWidth: 70 },
  statValue: { color: c.onSurface, fontSize: 18, fontWeight: "800" },
  statLabel: { color: c.muted, fontSize: 11, marginTop: 2 },
  primaryBtn: { backgroundColor: c.brandPrimary, borderRadius: 18, paddingVertical: 16, width: "100%", alignItems: "center", marginTop: 8 },
  primaryText: { color: c.onBrandPrimary, fontSize: 18, fontWeight: "800", letterSpacing: 1 },
  secondaryBtn: { backgroundColor: c.surfaceSecondary, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 18, alignItems: "center", flex: 1, borderWidth: 1, borderColor: c.border },
  secondaryText: { color: c.onSurfaceSecondary, fontSize: 15, fontWeight: "700" },
  resultRow: { flexDirection: "row", gap: 12, marginTop: 12, width: "100%" },
  tacticalRow: { position: "absolute", right: KB_RIGHT, flexDirection: "row", gap: KB_GAP },
  freezeDim: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)" },
  freezeSmash: { position: "absolute" },
  qtBubble: { position: "absolute", left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#FBF4E2", borderRadius: 16, padding: 10, borderWidth: 1, borderColor: "#E2D6B8", zIndex: 20, elevation: 20 },
  qtFace: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#B08D2F" },
  qtName: { color: "#1F2A22", fontSize: 12, fontWeight: "900", letterSpacing: 1 },
  qtText: { color: "#1F2A22", fontSize: 15, fontWeight: "600" },
  tutBubble: { position: "absolute", left: 16, right: 16, backgroundColor: "#FBF4E2", borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1, borderColor: "#E2D6B8" },
  tutBubbleText: { color: "#2A2A22", fontSize: 17, fontWeight: "800", textAlign: "center" },
  smashCue: { position: "absolute", alignSelf: "center", backgroundColor: "rgba(214,96,60,0.95)", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 5 },
  smashCueText: { color: "#FBF6E9", fontSize: 13, fontWeight: "900", letterSpacing: 2 },
  smashReady: { backgroundColor: "rgba(20,26,18,0.7)", borderWidth: 1.5, borderColor: "rgba(214,96,60,0.95)" },
  loadingCover: { ...abs(), backgroundColor: c.surfaceInverse, alignItems: "center", justifyContent: "center" },
  loadingTitle: { color: c.accentGold, fontSize: 30, fontWeight: "900", letterSpacing: 6 },
  skipLayer: { ...abs() },
  rotate: { flex: 1, backgroundColor: c.surfaceInverse, alignItems: "center", justifyContent: "center", padding: 32 },
  rotateEmoji: { fontSize: 48, marginBottom: 16 },
  rotateText: { color: c.onSurfaceInverse, fontSize: 18, fontWeight: "600", textAlign: "center" },
}));

function abs() {
  return { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 };
}
