import React, { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Atlas, Canvas, Path, Circle, Oval, Group, Skia, type SkImage } from "@shopify/react-native-skia";

import { COURT, netHeightAt } from "../config/court";
import type { GameSimulation } from "../sim/GameSimulation";
import { IMAGE_H, IMAGE_W, type Projector } from "../render/perspective";
import { Character, type CharacterColors, type CharacterView } from "./character";
import { courtVisual } from "./courts";
import { CHARACTER_SHEETS, courtLoadStatus, PLAYER_CHARACTER_ID, RIVAL_SHEETS, SPRITE_META, SPRITE_SCALE } from "./sprites";
import type { FarSpriteAnimator, NearSpriteAnimator } from "./spriteAnim";
import { useSpriteSheets } from "./spriteSheets";
import { disposeLater, recolorKeys } from "./recolor";
import { lookTargets } from "../meta/playerLook";

export interface SpriteProps {
  anim: NearSpriteAnimator; // updated by match.tsx before each render
  farAnim: FarSpriteAnimator; // rivals (same update / contact loop)
  partnerId: string;
  rivalLooks: string[]; // RIVAL_SHEETS key per far player ("" → placeholder)
  humanSlot: number;
  on: boolean; // DEV A/B switch (always on in release)
  courtside?: boolean; // R12 Match 10: QT watches from the far sideline (render only)
  playerLook?: { sheet: string; shirt: string }; // R12: "player_<body>_<skin>" + shirt id (recoloured once)
}
import { useTheme } from "@/src/theme";

interface Props {
  sim: GameSimulation;
  projector: Projector;
  width: number;
  height: number;
  frame: number; // bump to force re-render each simulation tick
  court?: string; // config.court → painted court image + edge fill
  onReady?: () => void; // fired once the court image (and sprite sheets) have loaded
  sprites?: SpriteProps;
}
const CW = SPRITE_META.cell[0], CH = SPRITE_META.cell[1], FX = SPRITE_META.feet[0], FY = SPRITE_META.feet[1];

// PerspectiveRenderer: projects logical court coordinates onto the painted
// court. Code-drawn lines/kitchen/net sit at the OFFICIAL projected positions
// so what the player sees always matches RuleManager. z (height) reads as a
// depth-scaled screen offset so the ball and its shadow separate as it rises.
export function GameCanvas({ sim, projector, width, height, frame, court, onReady, sprites }: Props) {
  const { colors } = useTheme();
  const cv = courtVisual(court);
  // Only the sheets this match needs (player, partner, rival 0, rival 1),
  // loaded via expo-asset behind the loading cover and cached for the session.
  // A sheet that fails falls back to the placeholder (reason in the DEV overlay).
  const partnerSrc = sprites ? CHARACTER_SHEETS[sprites.partnerId] : undefined;
  const rivalLooks = sprites?.rivalLooks;
  const partnerId = partnerSrc ? sprites!.partnerId : undefined;
  const hasSprites = !!sprites;
  // Memoised (never rebuilt per frame).
  const rivalIds = useMemo(() => (rivalLooks ?? []).map((l) => (l && RIVAL_SHEETS[l] ? l : undefined)), [rivalLooks]);
  const playerSheetId = sprites?.playerLook?.sheet ?? PLAYER_CHARACTER_ID;
  const shirt = sprites?.playerLook ? sprites.playerLook.shirt : null;
  const courtside = !!sprites?.courtside;
  const sheetIds = useMemo(() => [hasSprites ? playerSheetId : undefined, partnerId, rivalIds[0], rivalIds[1], courtside ? "rival_qt_front" : undefined], [hasSprites, playerSheetId, partnerId, rivalIds, courtside]);
  const sheets = useSpriteSheets(sheetIds);
  const rawPlayerSheet = sheets.sheets[0];
  // The human's sheet is recoloured ONCE (shirt, navy shorts, cream paddle) into
  // its own image; the old one is disposed when the look changes.
  const playerSheet = useMemo(() => (rawPlayerSheet && shirt ? recolorKeys(rawPlayerSheet, lookTargets(shirt)) : rawPlayerSheet), [rawPlayerSheet, shirt]);
  useEffect(() => () => {
    if (playerSheet && playerSheet !== rawPlayerSheet) disposeLater(playerSheet);
  }, [playerSheet, rawPlayerSheet]);
  const partnerSheet = sheets.sheets[1];
  // Far player k (in slot order) → rival sheet k.
  const farSlots = useMemo(() => sim.players.filter((p) => p.team === "far").map((p) => p.slot), [sim]);
  const [courtLoaded, setCourtLoaded] = useState(false);
  const [courtTry, setCourtTry] = useState(0);
  useEffect(() => {
    courtLoadStatus.text = "court: loading";
  }, [court]);
  const readySent = useRef(false);
  const sheetsReady = !sprites || sheets.done;
  useEffect(() => {
    if (!courtLoaded || readySent.current) return;
    const send = () => {
      if (readySent.current) return;
      readySent.current = true;
      onReady?.();
    };
    if (sheetsReady) return send();
    const t = setTimeout(send, 4000); // never trap the player behind the cover
    return () => clearTimeout(t);
  }, [courtLoaded, sheetsReady, onReady]);
  const sheetOf = (slot: number) => {
    if (!sprites?.on) return null;
    if (sim.players[slot].team === "far") {
      const k = farSlots.indexOf(slot);
      return k >= 0 && k < 2 && rivalIds[k] ? sheets.sheets[2 + k] : null;
    }
    return slot === sprites.humanSlot ? playerSheet : partnerSrc ? partnerSheet : null;
  };

  const seg = (
    pts: [number, number][],
  ) => {
    const p = Skia.Path.Make();
    const a = projector.ground(pts[0][0], pts[0][1]);
    p.moveTo(a.x, a.y);
    for (let i = 1; i < pts.length; i++) {
      const b = projector.ground(pts[i][0], pts[i][1]);
      p.lineTo(b.x, b.y);
    }
    return p;
  };

  // Court line paths (official positions).
  const lines = useMemo(() => {
    const W = COURT.WIDTH;
    const boundary = Skia.Path.Make();
    const c0 = projector.ground(0, 0);
    boundary.moveTo(c0.x, c0.y);
    [[W, 0], [W, COURT.LENGTH], [0, COURT.LENGTH], [0, 0]].forEach(([x, y]) => {
      const q = projector.ground(x, y);
      boundary.lineTo(q.x, q.y);
    });
    const kitchen = Skia.Path.Make();
    const kf = seg([[0, COURT.FAR_KITCHEN_Y], [W, COURT.FAR_KITCHEN_Y]]);
    const kn = seg([[0, COURT.NEAR_KITCHEN_Y], [W, COURT.NEAR_KITCHEN_Y]]);
    kitchen.addPath(kf);
    kitchen.addPath(kn);
    // Centre line: only from each kitchen line to the baseline.
    const center = Skia.Path.Make();
    center.addPath(seg([[W / 2, 0], [W / 2, COURT.FAR_KITCHEN_Y]]));
    center.addPath(seg([[W / 2, COURT.NEAR_KITCHEN_Y], [W / 2, COURT.LENGTH]]));
    return { boundary, kitchen, center };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projector]);

  // Kitchen fills (two trapezoids from net to each kitchen line).
  const kitchenFills = useMemo(() => {
    const W = COURT.WIDTH;
    const far = Skia.Path.Make();
    let q = projector.ground(0, COURT.FAR_KITCHEN_Y);
    far.moveTo(q.x, q.y);
    [[W, COURT.FAR_KITCHEN_Y], [W, COURT.NET_Y], [0, COURT.NET_Y]].forEach(([x, y]) => {
      const p = projector.ground(x, y);
      far.lineTo(p.x, p.y);
    });
    far.close();
    const near = Skia.Path.Make();
    q = projector.ground(0, COURT.NET_Y);
    near.moveTo(q.x, q.y);
    [[W, COURT.NET_Y], [W, COURT.NEAR_KITCHEN_Y], [0, COURT.NEAR_KITCHEN_Y]].forEach(([x, y]) => {
      const p = projector.ground(x, y);
      near.lineTo(p.x, p.y);
    });
    near.close();
    return { far, near };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projector]);

  // Net band (mesh) + tape + posts.
  const net = useMemo(() => {
    const ppf = projector.pxPerFootAt(COURT.NET_Y);
    const band = Skia.Path.Make();
    const bl = projector.ground(0, COURT.NET_Y);
    const br = projector.ground(COURT.WIDTH, COURT.NET_Y);
    const hSide = netHeightAt(0) * ppf * 0.82;
    const hCenter = netHeightAt(COURT.CENTER_X) * ppf * 0.82;
    const cm = projector.ground(COURT.CENTER_X, COURT.NET_Y);
    band.moveTo(bl.x, bl.y);
    band.lineTo(br.x, br.y);
    band.lineTo(br.x, br.y - hSide);
    band.quadTo(cm.x, cm.y - hCenter, bl.x, bl.y - hSide);
    band.close();
    const tape = Skia.Path.Make();
    tape.moveTo(bl.x, bl.y - hSide);
    tape.quadTo(cm.x, cm.y - hCenter, br.x, br.y - hSide);
    return { band, tape, bl, br, hSide };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projector]);

  const flash = sim.messages.find((m) => m.color === "error");

  // Near pair with a sheet: court shadow + ONE Atlas call per sheet (frame
  // rect + RSXform rebuilt per frame; no image / path / shader created).
  const drawSprite = (slot: number, sheet: SkImage) => {
    const a = sim.players[slot].team === "far" ? sprites!.farAnim : sprites!.anim;
    const x = a.drawX[slot], y = a.drawY[slot];
    const g = projector.ground(x, y);
    const ppf = projector.pxPerFootAt(y);
    const k = SPRITE_SCALE * ppf;
    const scale = ppf * 0.9;
    const bodyW = scale * 1.05;
    return (
      <Group key={slot}>
        <Oval x={g.x - bodyW * 0.7} y={g.y - scale * 0.25} width={bodyW * 1.4} height={scale * 0.5} color={colors.ballShadow} opacity={0.28} />
        <Atlas
          image={sheet}
          sprites={[Skia.XYWHRect(a.frame[slot] * CW, a.row[slot] * CH, CW, CH)]}
          transforms={[Skia.RSXform(k, 0, g.x - FX * k, g.y - FY * k)]}
        />
      </Group>
    );
  };

  // QT courtside (Match 10): idle row frames 0–7 at ~6 fps, just outside the far
  // sideline beside the net post, same scale as the players. No sim object.
  const qtSheet = courtside ? sheets.sheets[4] : null;
  const qtDraw = useMemo(() => {
    const x = -2.5, y = COURT.NET_Y - 1.5;
    const g = projector.ground(x, y);
    const k = SPRITE_SCALE * projector.pxPerFootAt(y);
    return {
      frames: Array.from({ length: 8 }, (_, f) => [Skia.XYWHRect(f * CW, SPRITE_META.rows.idle * CH, CW, CH)]),
      xf: [Skia.RSXform(k, 0, g.x - FX * k, g.y - FY * k)],
    };
  }, [projector]);

  const drawPlayer = (slot: number) => {
    const sheet = sheetOf(slot);
    if (sheet) return drawSprite(slot, sheet);
    const p = sim.players[slot];
    const g = projector.ground(p.x, p.y);
    const ppf = projector.pxPerFootAt(p.y);
    const scale = ppf * 0.9;
    const bodyW = scale * 1.05;
    const teamColor =
      p.colorKey === "teamYou" ? colors.teamYou : p.colorKey === "teamPartner" ? colors.teamPartner : colors.teamRival;
    const feetY = g.y;
    const globalRight = (p.team === "near") === (p.courtSide === "R");
    const view: CharacterView = p.team === "near" ? "back" : "front";

    // Wind-up (anticipation) starts the instant a valid swipe is accepted;
    // follow-through plays just after the REAL contact. These are cosmetic
    // poses only — they never imply a second contact.
    const windUp =
      sim.time - p.windUpCue < 0.25 && p.windUpCue > p.swingCue
        ? 1 - (sim.time - p.windUpCue) / 0.25
        : 0;
    const sinceHit = sim.time - p.swingCue;
    const swing = sinceHit < 0.25 ? 1 - sinceHit / 0.25 : 0;
    // Follow-through: paddle finishes across the body (0.1 → 0.4 s after contact).
    const follow = sinceHit > 0.1 && sinceHit < 0.4 ? Math.sin(((sinceHit - 0.1) / 0.3) * Math.PI) : 0;
    // Point reactions (first ~1.1 s of point_over): winners hop, losers slump.
    const sincePoint = sim.time - sim.lastPoint.time;
    const reacting = sim.phase !== "rally" && sincePoint < 1.1;
    const won = reacting && sim.lastPoint.winner === p.team;
    const hop = won ? Math.abs(Math.sin(sincePoint * 9)) * scale * 0.5 * (1 - sincePoint / 1.1) : 0;
    const slump = reacting && !won ? Math.min(1, sincePoint * 4) * (1 - sincePoint / 1.1) : 0;

    const charColors: CharacterColors = {
      primary: teamColor,
      bottom: colors.surfaceInverse,
      skin: "#E7C9A9",
      hair: "#3A2E26",
      shoes: colors.onSurface,
      paddle: colors.accentGold,
    };

    return (
      <Group key={slot}>
        <Oval
          rect={Skia.XYWHRect(g.x - bodyW * 0.7, feetY - scale * 0.25, bodyW * 1.4, scale * 0.5)}
          color={colors.ballShadow}
          opacity={0.28}
        />
        <Character
          geom={{ x: g.x, feetY, scale, globalRight }}
          colors={charColors}
          view={view}
          anim={{ windUp, swing, follow, hop, slump }}
        />
      </Group>
    );
  };

  const drawBall = () => {
    const b = sim.ball;
    if (!b.inPlay) return null;
    const g = projector.ground(b.x, b.y);
    const proj = projector.project(b.x, b.y, b.z);
    const ppf = projector.pxPerFootAt(b.y);
    const r = Math.max(3, ppf * 0.35);
    const shadowR = r * (1 + b.z * 0.04);
    const sinceContact = sim.time - sim.lastContact.time;
    const k = sinceContact >= 0 && sinceContact < 0.09 ? 1 - sinceContact / 0.09 : 0;
    const sq = 1 + 0.38 * k * (0.5 + sim.lastContact.power); // horizontal stretch
    const st = 1 - 0.22 * k; // vertical squash
    const trail = Skia.Path.Make();
    b.trail.forEach((t, i) => {
      const tp = projector.project(t.x, t.y, t.z);
      if (i === 0) trail.moveTo(tp.x, tp.y);
      else trail.lineTo(tp.x, tp.y);
    });
    return (
      <Group>
        <Oval rect={Skia.XYWHRect(g.x - shadowR, g.y - shadowR * 0.4, shadowR * 2, shadowR * 0.8)} color={colors.ballShadow} opacity={Math.max(0.12, 0.4 - b.z * 0.02)} />
        <Path path={trail} style="stroke" strokeWidth={r * 0.9} color={colors.ballColor} opacity={0.25} />
        {/* Squash & stretch for ~0.09 s after a REAL contact (Oval via numbers). */}
        <Oval x={proj.x - r * sq} y={proj.y - r * st} width={r * 2 * sq} height={r * 2 * st} color={colors.ballColor} />
        <Oval x={proj.x - r * sq} y={proj.y - r * st} width={r * 2 * sq} height={r * 2 * st} style="stroke" strokeWidth={1} color="#C9B400" opacity={0.7} />
        <Circle cx={proj.x - r * 0.3} cy={proj.y} r={r * 0.14} color="#C9B400" opacity={0.6} />
        <Circle cx={proj.x + r * 0.35} cy={proj.y - r * 0.2} r={r * 0.12} color="#C9B400" opacity={0.5} />
      </Group>
    );
  };

  // ONE contact flash per REAL contact: a quick expanding ring at the contact
  // point for 0.12 s (driven by sim.lastContact; never re-fires).
  const lc = sim.lastContact;
  const flashT = sim.time - lc.time;
  const contactFlash = flashT >= 0 && flashT < 0.12 && !lc.miss;
  const flashP = contactFlash ? projector.project(lc.x, lc.y, lc.z) : null;
  const flashR = contactFlash ? projector.pxPerFootAt(lc.y) * (0.5 + flashT * 9) : 0;

  // SERVE AIM HELPER: faint landing marker while I prepare my serve.
  const aim = sim.serveAimPreview();
  const aimG = aim ? projector.ground(aim.x, aim.y) : null;
  const aimR = aim ? projector.pxPerFootAt(aim.y) * 0.8 : 0;

  // "Let it bounce" cue: a subtle ring on the predicted landing spot (one Oval).
  const letBounce = sim.humanMustLetBounce() && sim.bounceCueSpot;
  const cue = letBounce ? projector.ground(sim.bounceCueSpot!.x, sim.bounceCueSpot!.y) : null;
  const cueR = cue ? projector.pxPerFootAt(sim.bounceCueSpot!.y) * 0.9 : 0;

  const farPlayers = sim.players.filter((p) => p.team === "far").map((p) => p.slot);
  // Far pair with sprites: farther-first (smaller y first).
  if (farPlayers.length === 2 && sprites?.on) {
    const yOf = (s: number) => sprites.farAnim.drawY[s];
    if (yOf(farPlayers[0]) > yOf(farPlayers[1])) farPlayers.reverse();
  }
  // Near pair drawn farther-first (smaller y first) so teammates overlap correctly.
  const nearPlayers = sim.players.filter((p) => p.team === "near").map((p) => p.slot);
  if (nearPlayers.length === 2 && sprites?.on) {
    const yOf = (s: number) => sprites.anim.drawY[s];
    if (yOf(nearPlayers[0]) > yOf(nearPlayers[1])) nearPlayers.reverse();
  }
  const ballFar = sim.ball.y < COURT.NET_Y;

  return (
    <View style={{ width, height }}>
      {/* Edge fill (static, per court): the artwork's own top/bottom edge
          tones, visible only where the court-fit leaves spare space. */}
      <LinearGradient
        colors={[cv.edgeTop, cv.edgeBottom]}
        style={{ position: "absolute", left: 0, top: 0, width, height }}
      />
      {/* Painted court as a background layer (expo-image reliably decodes the
          bundled asset on Expo Go, unlike Skia's image loader). It uses the
          SAME projector scale/offset so it stays pixel-aligned with the
          code-drawn lines rendered by the transparent Skia canvas above. */}
      <Image
        source={cv.image}
        style={{
          position: "absolute",
          left: projector.offsetX,
          top: projector.offsetY,
          width: IMAGE_W * projector.scale,
          height: IMAGE_H * projector.scale,
        }}
        contentFit="fill"
        cachePolicy="memory-disk"
        key={`court-${court}-${courtTry}`}
        onLoad={() => {
          courtLoadStatus.text = `court: loaded ${court ?? "default"}`;
          setCourtLoaded(true);
        }}
        onError={(e) => {
          const reason = String((e as { error?: string })?.error ?? "load error");
          // Retry up to twice by remounting with a new key.
          if (courtTry < 2) {
            setCourtTry((t) => t + 1);
            return;
          }
          console.warn("[court] background image failed to load", reason);
          courtLoadStatus.text = `court: failed ${court ?? "default"} – ${reason}`;
          setCourtLoaded(true); // never trap the player behind the loading cover
        }}
      />
      <Canvas style={{ width, height, backgroundColor: "transparent" }}>
        {/* Kitchen fills (own drawable layer, can flash) */}
        <Path path={kitchenFills.far} color={flash ? colors.kitchenFlash : colors.kitchenFill} opacity={flash ? 0.35 : 0.16} />
        <Path path={kitchenFills.near} color={flash ? colors.kitchenFlash : colors.kitchenFill} opacity={flash ? 0.35 : 0.16} />

        {/* Code-drawn lines */}
        <Path path={lines.boundary} style="stroke" strokeWidth={3.2} color={colors.courtLine} opacity={0.9} />
        <Path path={lines.center} style="stroke" strokeWidth={2.4} color={colors.courtLine} opacity={0.85} />
        <Path path={lines.kitchen} style="stroke" strokeWidth={2.6} color={colors.courtLine} opacity={0.9} />

        {cue && (
          <Oval
            rect={Skia.XYWHRect(cue.x - cueR, cue.y - cueR * 0.45, cueR * 2, cueR * 0.9)}
            style="stroke"
            strokeWidth={2}
            color={colors.accentGold}
            opacity={0.8}
          />
        )}

        {aimG && (
          <>
            <Oval x={aimG.x - aimR} y={aimG.y - aimR * 0.45} width={aimR * 2} height={aimR * 0.9} style="stroke" strokeWidth={1.5} color={colors.courtLine} opacity={0.55} />
            <Circle cx={aimG.x} cy={aimG.y} r={2.5} color={colors.courtLine} opacity={0.6} />
          </>
        )}

        {/* Far team behind the net */}
        {qtSheet ? <Atlas image={qtSheet} sprites={qtDraw.frames[Math.floor(frame / 10) % 8]} transforms={qtDraw.xf} /> : null}
        {farPlayers.map(drawPlayer)}
        {ballFar && drawBall()}

        {/* Net */}
        <Path path={net.band} color={colors.netColor} opacity={0.42} />
        <Path path={net.tape} style="stroke" strokeWidth={3} color={colors.courtLine} />
        <Circle cx={net.bl.x} cy={net.bl.y - net.hSide} r={4} color={colors.netPost} />
        <Circle cx={net.br.x} cy={net.br.y - net.hSide} r={4} color={colors.netPost} />

        {/* Near team in front of the net */}
        {nearPlayers.map(drawPlayer)}
        {!ballFar && drawBall()}

        {flashP && (
          <Circle cx={flashP.x} cy={flashP.y} r={flashR} style="stroke" strokeWidth={2.5} color="#FFFFFF" opacity={0.85 * (1 - flashT / 0.12)} />
        )}
      </Canvas>
    </View>
  );
}
