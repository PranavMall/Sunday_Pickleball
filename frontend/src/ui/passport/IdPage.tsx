// PASSPORT page 1: your ID (mock screen 2).
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import React from "react";
import { Platform, Pressable, Share, StyleSheet, View } from "react-native";

import { countryOf, flagOf } from "@/src/game/meta/countries";
import { gameEvents } from "@/src/game/meta/events";
import type { SaveDoc } from "@/src/game/meta/metaStore";
import { codeStrip, longDate } from "@/src/game/meta/passport";
import { lookKey } from "@/src/game/meta/playerLook";
import { withLink } from "@/src/game/meta/share";
import { shareText, trophiesWon } from "@/src/game/meta/trophies";
import { PLAYER_PORTRAITS } from "@/src/game/render/playerAssets";
import type { Identity } from "@/src/game/services/profile";
import { statsOf, useMatchLog } from "../HeaderActions";
import { KeyImage } from "../KeyArt";
import { Text } from "../Text";
import { Coin, SERIF, UI } from "../kit";
import { Perforation, useSwipeGuard } from "./Book";

const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" });

export function IdPage({ save, identity, onEdit }: { save: SaveDoc; identity: Identity | null; onEdit: (field: "name" | "team") => void }) {
  const router = useRouter();
  const g = useSwipeGuard();
  const log = useMatchLog();
  const st = statsOf(log);
  const p = save.player;
  const c = countryOf(p.country);
  const name = identity?.playerName ?? "";
  const team = identity?.teamName ?? "";
  const strip = codeStrip(p.country, name, team, p.joinedAt);
  const won = trophiesWon(save);
  const share = () => {
    gameEvents.share("passport");
    Share.share({ message: withLink(shareText(won)) }).catch(() => {});
  };
  return (
    <View style={{ flex: 1 }} testID="passport-id">
      <View style={styles.top}>
        <Text style={styles.kick}>PICKLE-BALLERS · PASSPORT</Text>
        <Text style={styles.kick} testID="passport-code">P&lt;{c.code3}</Text>
      </View>
      <View style={styles.idRow}>
        <View style={styles.photo} testID="passport-photo">
          <KeyImage source={PLAYER_PORTRAITS[lookKey(p.body, p.skin)]} shirt={p.shirt} width={100} height={120} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Label>NAME</Label>
          <Editable value={name} onPress={g(() => onEdit("name"))} testID="passport-edit-name" />
          <Label>FAMILY NAME (TEAM)</Label>
          <Editable value={team} onPress={g(() => onEdit("team"))} testID="passport-edit-team" />
          <Label>NATIONALITY</Label>
          <Text style={styles.val} numberOfLines={1} testID="passport-nationality">{flagOf(c.code)} {c.name}</Text>
          <Label>DATE OF JOINING</Label>
          <Text style={styles.val} testID="passport-joined">{longDate(p.joinedAt)}</Text>
        </View>
      </View>
      <View style={styles.twoCol}>
        <View style={{ flex: 1 }}>
          <Label>PICKLEBALLER NO.</Label>
          <Text style={styles.small}>Issued soon</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Label>SUPR RATING</Label>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Ionicons name="lock-closed" size={12} color={UI.muted} />
            <Text style={styles.small}>Coming soon</Text>
          </View>
        </View>
      </View>
      <Pressable testID="passport-share" accessibilityRole="button" accessibilityLabel="Share" onPress={g(share)} style={styles.strip}>
        <View style={{ flex: 1 }}>
          <Text style={styles.mono} numberOfLines={1}>{strip[0]}</Text>
          <Text style={styles.mono} numberOfLines={1}>{strip[1]}</Text>
        </View>
        <Ionicons name="share-social" size={14} color={UI.inkSoft} />
        <Text style={styles.shareText}>SHARE</Text>
      </Pressable>
      <Perforation />
      <View style={styles.recHead}>
        <Text style={styles.kick}>RECORDS</Text>
        <Pressable testID="passport-see-all" accessibilityRole="button" onPress={g(() => router.push("/records"))} style={styles.seeAll}>
          <Text style={styles.seeAllText}>See all ›</Text>
        </Pressable>
      </View>
      <View style={styles.tiles}>
        <Tile icon={<Coin size={14} />} value={String(save.coins)} label="COINS" testID="passport-coins" />
        <Tile icon={<Ionicons name="people" size={14} color={UI.fans} />} value={String(save.fans)} label="FANS" testID="passport-fans" />
        <Tile value={`${won.length}/4`} label="TROPHIES" testID="passport-trophies" />
        <Tile value={`${st.wins}–${st.losses}`} label="CAREER W–L" testID="passport-wl" />
        <Tile value={`${st.rate}%`} label="WIN RATE" testID="passport-rate" />
        <Tile value={String(st.longest)} label="LONGEST RALLY" testID="passport-rally" />
      </View>
    </View>
  );
}

const Label = ({ children }: { children: React.ReactNode }) => <Text style={styles.label}>{children}</Text>;

function Editable({ value, onPress, testID }: { value: string; onPress: () => void; testID: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`Edit ${value}`} onPress={onPress} hitSlop={12} style={styles.edit}>
      <Text style={styles.val} numberOfLines={1}>{value}</Text>
      <Ionicons name="pencil" size={14} color={UI.inkSoft} />
    </Pressable>
  );
}

function Tile({ icon, value, label, testID }: { icon?: React.ReactNode; value: string; label: string; testID: string }) {
  return (
    <View style={styles.tile} testID={testID}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        {icon}
        <Text style={styles.tileVal} numberOfLines={1}>{value}</Text>
      </View>
      <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", justifyContent: "space-between", marginTop: 2 },
  kick: { color: UI.inkSoft, fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  idRow: { flexDirection: "row", gap: 12, marginTop: 8 },
  photo: { width: 104, height: 124, borderRadius: 6, borderWidth: 1, borderColor: UI.line, backgroundColor: "#DDEBDD", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  label: { color: UI.muted, fontSize: 8.5, fontWeight: "800", letterSpacing: 1.1 },
  val: { color: UI.ink, fontFamily: SERIF, fontWeight: "700", fontSize: 15, flexShrink: 1 },
  edit: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 22 },
  twoCol: { flexDirection: "row", marginTop: 8 },
  small: { color: UI.inkSoft, fontSize: 12, fontWeight: "700" },
  strip: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8, minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, borderColor: UI.line },
  mono: { fontFamily: MONO, color: UI.inkSoft, fontSize: 10.5, letterSpacing: 0.5 },
  shareText: { color: UI.inkSoft, fontSize: 10.5, fontWeight: "800" },
  recHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  seeAll: { minHeight: 36, justifyContent: "center", paddingLeft: 12 },
  seeAllText: { color: UI.ink, fontSize: 13, fontWeight: "800" },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tile: { width: "31.5%", backgroundColor: "rgba(255,255,255,0.6)", borderRadius: 8, borderWidth: 1, borderColor: UI.line, paddingHorizontal: 6, paddingVertical: 5 },
  tileVal: { color: UI.ink, fontSize: 15, fontWeight: "800", flexShrink: 1 },
  tileLabel: { color: UI.muted, fontSize: 8.5, fontWeight: "800", letterSpacing: 0.8 },
});
