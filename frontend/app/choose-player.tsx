// CHOOSE YOUR PLAYER (Release 12 Part B, mock screen 1). All cream, no title row.
// from=first: fresh install (names empty, "Pick for me"); from=existing: a pre-R12
// save, once, names prefilled, cannot be dismissed; from=locker: Locker → "Your
// player" (back button, names hidden, SAVE).
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { initMeta, meta } from "@/src/game/meta";
import { countryOf, flagOf } from "@/src/game/meta/countries";
import { gameEvents } from "@/src/game/meta/events";
import { PLAYER_BODIES, SHIRT_COLORS, SKIN_SWATCH, bodyDef, lookKey, randomLook, type BodyId, type SkinId } from "@/src/game/meta/playerLook";
import { PLAYER_CHIPS, PLAYER_PORTRAITS, PLAYER_SHEETS } from "@/src/game/render/playerAssets";
import { getIdentity, PLAYER_NAME_POOL, saveIdentity, TEAM_NAME_POOL, validateName } from "@/src/game/services/profile";
import { CountrySheet } from "@/src/ui/CountrySheet";
import { KeyImage, PlayerOnCourt } from "@/src/ui/KeyArt";
import { Text, TextInput } from "@/src/ui/Text";
import { GoldButton, IconSquare, UI } from "@/src/ui/kit";

const LOGO = require("@/assets/images/logo_pickleballers.webp");
type From = "first" | "existing" | "locker";
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

export default function ChoosePlayer() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ from?: string }>();
  const from: From = params.from === "existing" || params.from === "locker" ? params.from : "first";
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [team, setTeam] = useState("");
  const [country, setCountry] = useState("IN");
  const [body, setBody] = useState<BodyId>("woman1");
  const [skin, setSkin] = useState<SkinId>("medium");
  const [shirt, setShirt] = useState("teal");
  const [random, setRandom] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countryOpen, setCountryOpen] = useState(false);
  const [kb, setKb] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      await initMeta();
      const id = from === "first" ? null : await getIdentity();
      if (!alive) return;
      if (meta.loaded) {
        const p = meta.doc.player;
        setBody(p.body);
        setSkin(p.skin);
        setShirt(p.shirt);
        setCountry(p.country);
      }
      if (id) {
        setName(id.playerName);
        setTeam(id.teamName);
      }
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, [from]);

  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setKb(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setKb(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);

  // The one-time picker cannot be dismissed (QT stops being your body).
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (from !== "locker") return true;
        leave();
        return true;
      });
      return () => sub.remove();
    }, [from, router]),
  );

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const chooseBody = (b: BodyId) => {
    setBody(b);
    const skins = bodyDef(b).skins as SkinId[];
    if (!skins.includes(skin)) setSkin(skins[1]);
  };
  const pickForMe = () => {
    const r = randomLook();
    setBody(r.body);
    setSkin(r.skin);
    setShirt(r.shirt);
    if (!name.trim()) setName(pick(PLAYER_NAME_POOL));
    if (!team.trim()) setTeam(pick(TEAM_NAME_POOL));
    setRandom(true);
    setError(null);
  };

  const submit = async () => {
    if (from !== "locker") {
      const n = validateName(name, "Your name");
      const t = validateName(team, "Team name");
      if (!n.ok || !t.ok) return setError(n.error ?? t.error ?? null);
      await saveIdentity(n.value, t.value);
    }
    if (meta.loaded) meta.setPlayer({ body, skin, shirt, country });
    gameEvents.playerChosen({ body, skin, shirt, country, from, random });
    if (from === "locker") return leave();
    router.replace(from === "first" ? "/?welcome=1" : "/");
  };

  const key = lookKey(body, skin);
  const paneH = kb ? 90 : 150;
  const c = countryOf(country);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 6 }]} testID="choose-player-screen">
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 12 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.logoRow}>
          {from === "locker" ? (
            <View style={styles.back}>
              <IconSquare icon="chevron-back" label="Back" testID="back-button" onPress={leave} size={40} />
            </View>
          ) : null}
          <Image source={LOGO} style={styles.logo} contentFit="contain" accessibilityLabel="Pickle-Ballers" />
        </View>

        {from !== "locker" ? (
          <View style={styles.row}>
            <Field label="YOUR NAME" value={name} onChange={(v) => (setName(v), setError(null))} testID="picker-name" />
            <Field label="TEAM NAME" value={team} onChange={(v) => (setTeam(v), setError(null))} testID="picker-team" />
          </View>
        ) : null}
        {error ? <Text style={styles.error} testID="picker-error">{error}</Text> : null}

        <Pressable testID="picker-country" accessibilityRole="button" accessibilityLabel={`Country ${c.name}`} onPress={() => setCountryOpen(true)} style={[styles.field, styles.countryField]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>COUNTRY</Text>
            <Text style={styles.fieldValue} numberOfLines={1}>
              {flagOf(c.code)} {c.name}
            </Text>
          </View>
          <Ionicons name="chevron-down" size={18} color={UI.inkSoft} />
        </Pressable>

        <View style={styles.row}>
          <View style={[styles.pane, styles.paneFace, { height: paneH }]} testID="picker-face">
            {ready ? <KeyImage source={PLAYER_PORTRAITS[key]} shirt={shirt} width={paneH - 22} height={paneH - 22} /> : null}
            <Text style={styles.paneLabel}>YOU</Text>
          </View>
          <View style={[styles.pane, { height: paneH }]} testID="picker-court">
            {ready ? <PlayerOnCourt sheet={PLAYER_SHEETS[key]} shirt={shirt} width={140} height={paneH - 22} /> : null}
            <Text style={styles.paneLabel}>↔ ON COURT</Text>
          </View>
        </View>

        <Text style={styles.kicker}>PLAYER</Text>
        <View style={styles.row}>
          {PLAYER_BODIES.map((b) => {
            const sk = (b.skins as SkinId[]).includes(skin) ? skin : b.skins[1];
            const sel = b.id === body;
            return (
              <Pressable key={b.id} testID={`picker-body-${b.id}`} accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={() => chooseBody(b.id)} style={[styles.chip, sel && styles.chipSel]}>
                {ready ? <KeyImage source={PLAYER_CHIPS[lookKey(b.id, sk)]} shirt={shirt} width={44} height={46} /> : null}
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.kicker}>SKIN</Text>
        <View style={styles.swatches}>
          {bodyDef(body).skins.map((s) => (
            <Swatch key={s} color={SKIN_SWATCH[s]} selected={s === skin} onPress={() => setSkin(s)} testID={`picker-skin-${s}`} />
          ))}
        </View>

        <Text style={styles.kicker}>SHIRT</Text>
        <View style={styles.swatches}>
          {SHIRT_COLORS.map((s) => (
            <Swatch key={s.id} color={s.hex} selected={s.id === shirt} onPress={() => setShirt(s.id)} testID={`picker-shirt-${s.id}`} small />
          ))}
        </View>

        <GoldButton big label={from === "locker" ? "SAVE" : "LET'S PLAY"} testID="picker-submit" onPress={submit} disabled={!ready} style={{ marginTop: 6 }} />
        {from === "first" ? (
          <Pressable testID="picker-random" accessibilityRole="button" onPress={pickForMe} style={styles.random}>
            <Text style={styles.randomText}>Pick for me</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <CountrySheet
        visible={countryOpen}
        selected={country}
        onClose={() => setCountryOpen(false)}
        onPick={(code) => {
          setCountry(code);
          setCountryOpen(false);
        }}
      />
    </View>
  );
}

function Field({ label, value, onChange, testID }: { label: string; value: string; onChange: (v: string) => void; testID: string }) {
  return (
    <View style={[styles.field, { flex: 1 }]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput testID={testID} value={value} onChangeText={onChange} maxLength={18} autoCorrect={false} style={styles.input} placeholder="2–18 letters" placeholderTextColor={UI.muted} />
    </View>
  );
}

function Swatch({ color, selected, onPress, testID, small }: { color: string; selected: boolean; onPress: () => void; testID: string; small?: boolean }) {
  const d = small ? 32 : 36;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} hitSlop={6} style={[styles.swatchHit, selected && styles.swatchSel]}>
      <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: color, borderWidth: 1, borderColor: "rgba(0,0,0,0.15)" }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: UI.cream },
  content: { paddingHorizontal: 16, gap: 5 },
  logoRow: { height: 46, justifyContent: "center", alignItems: "center" },
  logo: { width: 200, height: 46 },
  back: { position: "absolute", left: 0, top: 3 },
  row: { flexDirection: "row", gap: 8 },
  field: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: UI.line, paddingHorizontal: 10, paddingTop: 5, minHeight: 46 },
  countryField: { flexDirection: "row", alignItems: "center", paddingBottom: 5 },
  fieldLabel: { color: UI.muted, fontSize: 9.5, fontWeight: "800", letterSpacing: 1.2 },
  fieldValue: { color: UI.ink, fontSize: 16, fontWeight: "700", marginTop: 1 },
  input: { color: UI.ink, fontSize: 16, fontWeight: "700", paddingVertical: 2, minHeight: 30 },
  error: { color: UI.red, fontSize: 12.5, fontWeight: "700" },
  pane: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: UI.line, backgroundColor: UI.creamDeep, alignItems: "center", justifyContent: "flex-end", paddingBottom: 4, overflow: "hidden" },
  paneFace: { backgroundColor: "#DDEBDD" },
  paneLabel: { color: UI.inkSoft, fontSize: 10.5, fontWeight: "800", letterSpacing: 1 },
  kicker: { color: "#1E4D33", fontSize: 11, fontWeight: "800", letterSpacing: 2, marginTop: 2 },
  chip: { flex: 1, height: 50, borderRadius: 12, borderWidth: 1, borderColor: UI.line, backgroundColor: UI.creamDeep, alignItems: "center", justifyContent: "center" },
  chipSel: { borderWidth: 3, borderColor: UI.gold, backgroundColor: "#FFF6D8" },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 3 },
  swatchHit: { width: 38, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 3, borderColor: "transparent" },
  swatchSel: { borderColor: UI.gold },
  random: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  randomText: { color: UI.ink, fontSize: 15, fontWeight: "700", textDecorationLine: "underline" },
});
