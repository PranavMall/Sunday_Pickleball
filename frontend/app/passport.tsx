// PASSPORT (Release 12 Part C): the flip-book. Page 1 your ID, then one page
// per unlocked court (Career order), then locked courts 4 per page.
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Fullscreen } from "@/src/components/fullscreen";
import { meta } from "@/src/game/meta";
import { type CourtId } from "@/src/game/meta/economyConfig";
import { passportPages, quickPlayLine } from "@/src/game/meta/passport";
import { analytics } from "@/src/game/services/analytics";
import { saveIdentity, validateName } from "@/src/game/services/profile";
import { DestinationBar } from "@/src/ui/DestinationBar";
import { InboxButton, Overlay, useMatchLog } from "@/src/ui/HeaderActions";
import { PassportBook } from "@/src/ui/passport/Book";
import { CourtPage, LockedPage } from "@/src/ui/passport/CourtPage";
import { IdPage } from "@/src/ui/passport/IdPage";
import { Text, TextInput } from "@/src/ui/Text";
import { GoldButton, UI } from "@/src/ui/kit";
import { useSave } from "@/src/ui/useSave";

const LEVELS = [
  { key: "ROOKIE", label: "Rookie" },
  { key: "CLUB", label: "Club" },
  { key: "PRO", label: "Pro" },
] as const;

export default function Passport() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ page?: string }>();
  const { save, identity, refresh } = useSave();
  const log = useMatchLog();
  const pages = passportPages(save?.career.cleared ?? []);
  const [index, setIndex] = useState(() => Math.max(0, Number(params.page ?? 1) - 1));
  const [diffFor, setDiffFor] = useState<CourtId | null>(null);
  const [edit, setEdit] = useState<"name" | "team" | null>(null);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const i = Math.min(index, pages.length - 1);
  const onPage = useCallback((n: number) => analytics.track("passport_view", { page: n + 1 }), []);
  useEffect(() => {
    onPage(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pageW = width - 28 - 12 - 28; // screen margin, spine, page padding
  const sceneryH = Math.max(110, Math.min(170, height - 560));
  const paidLeft = save && meta.loaded ? meta.quickPaidLeft(Date.now()) : 7;

  const render = (n: number) => {
    if (!save) return null;
    const pg = pages[n];
    if (pg.kind === "id") return <IdPage save={save} identity={identity} onEdit={(f) => (setEdit(f), setDraft(f === "name" ? identity?.playerName ?? "" : identity?.teamName ?? ""), setErr(null))} />;
    if (pg.kind === "locked") return <LockedPage courts={pg.courts} save={save} />;
    const court = pg.court;
    return (
      <CourtPage
        court={court}
        save={save}
        log={log}
        width={pageW}
        sceneryH={sceneryH}
        playLine={quickPlayLine(paidLeft)}
        onPlay={() => setDiffFor(court)}
        onTrain={() => {
          analytics.track("passport_train", { court });
          router.push({ pathname: "/match", params: { mode: "training", court } });
        }}
        onHome={() => meta.loaded && meta.setHomeCourt(court) && refresh()}
      />
    );
  };

  const saveName = async () => {
    const v = validateName(draft, edit === "name" ? "Name" : "Team name");
    if (!v.ok) return setErr(v.error ?? null);
    await saveIdentity(edit === "name" ? v.value : identity?.playerName ?? "", edit === "team" ? v.value : identity?.teamName ?? "");
    setEdit(null);
    refresh();
  };

  return (
    <View style={styles.root} testID="passport-screen">
      <Fullscreen />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <InboxButton save={save} onChange={refresh} />
      </View>
      <View style={styles.body}>{save ? <PassportBook count={pages.length} index={i} setIndex={setIndex} onPage={onPage} render={render} /> : null}</View>
      <DestinationBar active="passport" />

      <Overlay visible={!!diffFor} title="Play a match here" onClose={() => setDiffFor(null)} testID="passport-difficulty">
        {LEVELS.map((l) => (
          <Pressable
            key={l.key}
            testID={`passport-diff-${l.key.toLowerCase()}`}
            accessibilityRole="button"
            style={styles.diffRow}
            onPress={() => {
              const court = diffFor!;
              setDiffFor(null);
              analytics.track("passport_play", { court, difficulty: l.key });
              router.push({ pathname: "/match", params: { mode: "quick", difficulty: l.key, court } });
            }}
          >
            <Text style={styles.diffText}>{l.label}</Text>
          </Pressable>
        ))}
      </Overlay>
      <Overlay visible={!!edit} title={edit === "team" ? "Family name (team)" : "Name"} onClose={() => setEdit(null)} testID="passport-edit">
        <TextInput testID="passport-edit-input" value={draft} onChangeText={(t) => (setDraft(t), setErr(null))} maxLength={18} autoFocus autoCorrect={false} style={styles.input} />
        {err ? <Text style={styles.err}>{err}</Text> : null}
        <GoldButton label="SAVE" testID="passport-edit-save" onPress={saveName} style={{ marginTop: 10 }} />
      </Overlay>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "transparent" },
  header: { paddingHorizontal: 16, paddingBottom: 6, flexDirection: "row", justifyContent: "flex-end" },
  body: { flex: 1, paddingHorizontal: 14, paddingBottom: 4 },
  diffRow: { minHeight: 52, justifyContent: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: UI.line },
  diffText: { color: UI.ink, fontSize: 18, fontWeight: "800" },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: UI.line, borderRadius: 12, minHeight: 48, paddingHorizontal: 12, fontSize: 17, color: UI.ink },
  err: { color: UI.red, fontSize: 13, fontWeight: "700", marginTop: 6 },
});
