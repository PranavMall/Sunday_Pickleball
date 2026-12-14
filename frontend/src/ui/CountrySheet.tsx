// COUNTRY list (picker + Passport): a searchable sheet of every ISO country.
import { Ionicons } from "@react-native-vector-icons/ionicons";
import React, { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { flagOf, searchCountries } from "@/src/game/meta/countries";
import { Text, TextInput } from "./Text";
import { UI } from "./kit";

export function CountrySheet({ visible, selected, onPick, onClose }: { visible: boolean; selected: string; onPick: (code: string) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const list = useMemo(() => searchCountries(q), [q]);
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.wrap, { paddingTop: insets.top + 24 }]}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]} testID="country-sheet">
          <View style={styles.searchRow}>
            <Ionicons name="search" size={18} color={UI.muted} />
            <TextInput testID="country-search" value={q} onChangeText={setQ} placeholder="Search countries" placeholderTextColor={UI.muted} style={styles.search} autoCorrect={false} />
            <Pressable testID="country-close" accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
              <Ionicons name="close" size={22} color={UI.ink} />
            </Pressable>
          </View>
          <FlatList
            data={list}
            keyExtractor={(c) => c.code}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            renderItem={({ item }) => (
              <Pressable testID={`country-${item.code}`} accessibilityRole="button" onPress={() => onPick(item.code)} style={({ pressed }) => [styles.row, item.code === selected && styles.rowSel, pressed && { opacity: 0.7 }]}>
                <Text style={styles.flag}>{flagOf(item.code)}</Text>
                <Text style={styles.name}>{item.name}</Text>
                {item.code === selected ? <Ionicons name="checkmark" size={20} color={UI.green} /> : null}
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "rgba(20,26,18,0.6)", justifyContent: "flex-end" },
  sheet: { flex: 1, backgroundColor: UI.cream, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16, paddingTop: 12 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: UI.line, borderRadius: 12, paddingLeft: 10, backgroundColor: "#fff", marginBottom: 8 },
  search: { flex: 1, minHeight: 44, color: UI.ink, fontSize: 16 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: UI.line, paddingHorizontal: 4 },
  rowSel: { backgroundColor: "rgba(246,201,74,0.18)" },
  flag: { fontSize: 22 },
  name: { flex: 1, color: UI.ink, fontSize: 16 },
});
