// PASSPORT court pages (mock screens 3–5): an unlocked court, and STILL TO VISIT.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { COURT_NAMES, COURT_TROPHY, COURT_WITTY, STAGE_NAMES, type CourtId } from "@/src/game/meta/economyConfig";
import type { SaveDoc } from "@/src/game/meta/metaStore";
import { courtRange, dayKeyFromMs, longDate, stampDate } from "@/src/game/meta/passport";
import { TROPHY_BY_STAGE } from "@/src/game/render/sprites";
import type { MatchResultRecord } from "@/src/game/services/matchLog";
import { CourtImage } from "../CourtThumb";
import { Text } from "../Text";
import { SERIF, UI } from "../kit";
import { Perforation, useSwipeGuard } from "./Book";

const CROP = { x: 112, y: 0, w: 800, h: 560 };

// The Career level-card crop of the court's painting.
export function Scenery({ court, width, height, grey }: { court: CourtId; width: number; height: number; grey?: boolean }) {
  const s = Math.max(width / CROP.w, height / CROP.h);
  return (
    <View style={[styles.scenery, { width, height }, grey && { opacity: 0.45 }]}>
      <CourtImage court={court} style={{ position: "absolute", left: -CROP.x * s + (width - CROP.w * s) / 2, top: -CROP.y * s, width: 1024 * s, height: 1536 * s }} contentFit="fill" />
      {grey ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(200,200,200,0.55)" }]} /> : null}
    </View>
  );
}

export function Stamp({ court, date, size }: { court: CourtId; date: string; size: number }) {
  return (
    <View style={[styles.stamp, { width: size, height: size, borderRadius: size / 2 }]} testID={`stamp-${court}`}>
      <View style={[styles.stampInner, { borderRadius: size / 2 - 4 }]}>
        <Text style={[styles.stampName, { fontSize: size * 0.12 }]} numberOfLines={2}>{COURT_NAMES[court].toUpperCase()}</Text>
        <Text style={[styles.stampDate, { fontSize: size * 0.13 }]}>{stampDate(date)}</Text>
      </View>
    </View>
  );
}

function EmptyStamp({ size }: { size: number }) {
  return (
    <View style={[styles.empty, { width: size, height: size, borderRadius: size / 2 }]} testID="stamp-empty">
      <Text style={styles.emptyText}>Win here{"\n"}to stamp</Text>
    </View>
  );
}

function Trophy({ court, save, size }: { court: CourtId; save: SaveDoc; size: number }) {
  const key = COURT_TROPHY[court];
  if (!key) return null;
  const rec = save.career.trophies[key];
  return (
    <View style={{ alignItems: "center", width: size + 24 }} testID={`trophy-${court}`}>
      <Image source={TROPHY_BY_STAGE[key]} style={[{ width: size, height: size }, !rec && { opacity: 0.45 }]} tintColor={rec ? undefined : "#9A9A9A"} contentFit="contain" />
      <Text style={styles.trophyName} numberOfLines={2}>{STAGE_NAMES[key]}</Text>
      {rec ? <Text style={styles.trophyWon}>Won {longDate(dayKeyFromMs(rec.wonAt))}</Text> : null}
    </View>
  );
}

export function CourtPage({ court, save, log, width, sceneryH, playLine, onPlay, onTrain, onHome }: { court: CourtId; save: SaveDoc; log: MatchResultRecord[] | null; width: number; sceneryH: number; playLine: string; onPlay: () => void; onTrain: () => void; onHome: () => void }) {
  const r = courtRange(court);
  const wins = (log ?? []).filter((m) => m.court === court && m.winner === "near").length;
  const stamp = save.passport.stamps[court];
  const home = save.passport.homeCourt === court;
  const hasTrophy = !!COURT_TROPHY[court];
  const stampSize = hasTrophy ? 72 : 92;
  const g = useSwipeGuard();
  return (
    <View style={{ flex: 1 }} testID={`passport-court-${court}`}>
      <View>
        <Scenery court={court} width={width} height={sceneryH} />
        {home ? (
          <View style={styles.ribbon} testID="home-court-ribbon">
            <Text style={styles.ribbonText}>★ HOME COURT</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.infoRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{COURT_NAMES[court]}</Text>
          <Text style={styles.meta} testID="court-record">
            Matches {r.first === r.last ? r.first : `${r.first}–${r.last}`} · Your record here: {wins ? `${wins} ${wins === 1 ? "win" : "wins"}` : "not yet"}
          </Text>
          <Text style={styles.witty}>“{COURT_WITTY[court]}”</Text>
        </View>
        <View style={{ alignItems: "center", gap: 4 }}>
          {stamp ? <Stamp court={court} date={stamp} size={stampSize} /> : <EmptyStamp size={stampSize} />}
        </View>
        <Trophy court={court} save={save} size={52} />
      </View>
      <View style={{ flex: 1 }} />
      <Perforation />
      <Pressable testID="passport-play" accessibilityRole="button" onPress={g(onPlay)} style={({ pressed }) => [styles.play, pressed && { opacity: 0.88 }]}>
        <Text style={styles.playText}>PLAY A MATCH HERE</Text>
        <Text style={styles.playSub} numberOfLines={1}>{playLine}</Text>
      </Pressable>
      <View style={styles.btnRow}>
        <Pressable testID="passport-train" accessibilityRole="button" onPress={g(onTrain)} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]}>
          <Text style={styles.btnText}>TRAIN HERE</Text>
          <Text style={styles.btnSub}>Practice Drills{"\n"}No Coins</Text>
        </Pressable>
        <Pressable testID="passport-home-court" accessibilityRole="button" accessibilityState={{ selected: home }} onPress={g(onHome)} style={({ pressed }) => [styles.btn, home && styles.btnHome, pressed && { opacity: 0.85 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Ionicons name={home ? "star" : "star-outline"} size={14} color={home ? UI.goldDeep : UI.ink} />
            <Text style={styles.btnText}>{home ? "YOUR HOME COURT" : "MAKE HOME COURT"}</Text>
          </View>
          <Text style={styles.btnSub}>Quick Play & Training{"\n"}Start Here</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function LockedPage({ courts, save }: { courts: CourtId[]; save: SaveDoc }) {
  return (
    <View style={{ flex: 1 }} testID="passport-locked">
      <Text style={styles.kick}>STILL TO VISIT</Text>
      {courts.map((c, i) => (
        <View key={c} style={[styles.lockRow, i > 0 && styles.lockRule]} testID={`locked-${c}`}>
          <Scenery court={c} width={96} height={67} grey />
          <View style={{ flex: 1 }}>
            <Text style={styles.lockName}>{COURT_NAMES[c]}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Ionicons name="lock-closed" size={11} color={UI.muted} />
              <Text style={styles.lockReach}>Reach Match {courtRange(c).first}</Text>
            </View>
            <Text style={styles.lockWitty}>“{COURT_WITTY[c]}”</Text>
          </View>
          {COURT_TROPHY[c] ? <Image source={TROPHY_BY_STAGE[COURT_TROPHY[c]!]} style={{ width: 30, height: 36, opacity: save.career.trophies[COURT_TROPHY[c]!] ? 1 : 0.35 }} tintColor="#9A9A9A" contentFit="contain" /> : null}
        </View>
      ))}
    </View>
  );
}

const STAMP_RED = "#C0392B";
const styles = StyleSheet.create({
  scenery: { borderRadius: 8, overflow: "hidden", backgroundColor: UI.creamDeep },
  ribbon: { position: "absolute", top: 8, left: 8, backgroundColor: UI.gold, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: UI.goldDeep },
  ribbonText: { color: UI.goldInk, fontSize: 11, fontWeight: "900", letterSpacing: 1 },
  infoRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 8 },
  name: { color: UI.ink, fontFamily: SERIF, fontWeight: "700", fontSize: 22 },
  meta: { color: UI.ink, fontSize: 11.5, fontWeight: "700", marginTop: 1 },
  witty: { color: UI.inkSoft, fontFamily: SERIF, fontStyle: "italic", fontSize: 13, marginTop: 4, lineHeight: 17 },
  stamp: { borderWidth: 2.5, borderColor: STAMP_RED, padding: 2, transform: [{ rotate: "-12deg" }], opacity: 0.88 },
  stampInner: { flex: 1, borderWidth: 1, borderColor: STAMP_RED, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  stampName: { color: STAMP_RED, fontWeight: "900", textAlign: "center", letterSpacing: 0.5 },
  stampDate: { color: STAMP_RED, fontWeight: "800", marginTop: 1 },
  empty: { borderWidth: 1.5, borderStyle: "dashed", borderColor: UI.muted, alignItems: "center", justifyContent: "center" },
  emptyText: { color: UI.muted, fontSize: 10, fontWeight: "700", textAlign: "center" },
  trophyName: { color: UI.ink, fontSize: 9.5, fontWeight: "800", textAlign: "center" },
  trophyWon: { color: UI.inkSoft, fontSize: 8.5, textAlign: "center" },
  play: { backgroundColor: UI.gold, borderRadius: 14, borderWidth: 1.5, borderColor: UI.goldDeep, alignItems: "center", justifyContent: "center", minHeight: 54, paddingVertical: 4 },
  playText: { color: UI.goldInk, fontSize: 18, fontWeight: "900", letterSpacing: 1 },
  playSub: { color: UI.goldInk, fontSize: 11, fontWeight: "600" },
  btnRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  btn: { flex: 1, minHeight: 54, borderRadius: 12, borderWidth: 1.5, borderColor: UI.line, backgroundColor: "#FFF9EA", alignItems: "center", justifyContent: "center", paddingVertical: 4 },
  btnHome: { borderColor: UI.gold, borderWidth: 2.5 },
  btnText: { color: UI.ink, fontSize: 12.5, fontWeight: "900" },
  btnSub: { color: UI.inkSoft, fontSize: 10, textAlign: "center" },
  kick: { color: UI.inkSoft, fontSize: 10, fontWeight: "800", letterSpacing: 1.5, marginTop: 2, marginBottom: 4 },
  lockRow: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 8 },
  lockRule: { borderTopWidth: 1, borderTopColor: "rgba(74,69,52,0.25)" },
  lockName: { color: UI.ink, fontFamily: SERIF, fontWeight: "700", fontSize: 16 },
  lockReach: { color: UI.muted, fontSize: 11, fontWeight: "700" },
  lockWitty: { color: UI.inkSoft, fontFamily: SERIF, fontStyle: "italic", fontSize: 11.5, marginTop: 2 },
});
