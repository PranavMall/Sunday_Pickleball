// PASSPORT BOOK: paper page, dark green spine (left), inner rule, page turns
// around the spine (Reanimated rotateY + perspective, ~300 ms on the UI
// thread; Reduce Motion = a cross-fade). Swipe left / right or "Turn ›".
import { Ionicons } from "@react-native-vector-icons/ionicons";
import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";

import { Text } from "../Text";
import { UI } from "../kit";

export const PAPER = "#F8EED6";

// A swipe that starts on a button must only turn the page: buttons on a page
// wrap their handlers in useSwipeGuard(), which ignores a press during / just
// after a page swipe.
const SwipeGuard = createContext<(fn: () => void) => () => void>((fn) => fn);
export const useSwipeGuard = () => useContext(SwipeGuard);
const SPINE = "#2C4A3A";

export function PassportBook({ count, render, onPage, index, setIndex }: { count: number; render: (i: number) => React.ReactNode; onPage?: (i: number) => void; index: number; setIndex: (i: number) => void }) {
  const still = useReducedMotion();
  const rot = useSharedValue(0);
  const fade = useSharedValue(1);
  const [busy, setBusy] = useState(false);
  const swipedAt = useRef(0);
  const markSwipe = useCallback(() => {
    swipedAt.current = Date.now();
  }, []);
  const guard = useCallback((fn: () => void) => () => {
    if (Date.now() - swipedAt.current > 450) fn();
  }, []);

  const show = useCallback(
    (i: number) => {
      setIndex(i);
      onPage?.(i);
    },
    [setIndex, onPage],
  );
  const done = useCallback(() => setBusy(false), []);

  const turn = useCallback(
    (to: number) => {
      if (busy || to < 0 || to >= count || to === index) return;
      setBusy(true);
      const fwd = to > index;
      if (still) {
        fade.value = withTiming(0, { duration: 150 }, () => {
          runOnJS(show)(to);
          fade.value = withTiming(1, { duration: 150 }, () => runOnJS(done)());
        });
        return;
      }
      // Half turn away from the reader, swap, half turn back in (around the spine).
      rot.value = withTiming(fwd ? -90 : 90, { duration: 150 }, () => {
        runOnJS(show)(to);
        rot.value = fwd ? 90 : -90;
        rot.value = withTiming(0, { duration: 150 }, () => runOnJS(done)());
      });
    },
    [busy, count, index, still, fade, rot, show, done],
  );

  const pan = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onStart(() => {
      runOnJS(markSwipe)();
    })
    .onEnd((e) => {
      runOnJS(markSwipe)();
      if (e.translationX < -40) runOnJS(turn)(index + 1);
      else if (e.translationX > 40) runOnJS(turn)(index - 1);
    });

  const pageStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ perspective: 1200 }, { rotateY: `${rot.value}deg` }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.book} testID="passport-book">
        <View style={styles.spine} />
        <Animated.View style={[styles.page, pageStyle]} testID={`passport-page-${index + 1}`}>
          <View style={styles.rule} pointerEvents="none" />
          <SwipeGuard.Provider value={guard}>
            <View style={{ flex: 1 }}>{render(index)}</View>
          </SwipeGuard.Provider>
          <View style={styles.footer}>
            {index > 0 ? (
              <Pressable testID="passport-id-page" accessibilityRole="button" onPress={() => turn(0)} style={styles.foot}>
                <Ionicons name="chevron-back" size={14} color={UI.inkSoft} />
                <Text style={styles.footText}>ID page</Text>
              </Pressable>
            ) : (
              <View style={styles.foot} />
            )}
            <Text style={styles.pageNo} testID="passport-page-count">
              Page {index + 1} of {count}
            </Text>
            {index < count - 1 ? (
              <Pressable testID="passport-turn" accessibilityRole="button" onPress={() => turn(index + 1)} style={[styles.foot, { justifyContent: "flex-end" }]}>
                <Text style={styles.footText}>Turn</Text>
                <Ionicons name="chevron-forward" size={14} color={UI.inkSoft} />
              </Pressable>
            ) : (
              <View style={styles.foot} />
            )}
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

// Horizontal perforation: a dotted line with a punched hole at each end.
export function Perforation() {
  return (
    <View style={styles.perf}>
      <View style={[styles.hole, { left: -20 }]} />
      <View style={styles.dots} />
      <View style={[styles.hole, { right: -20 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  book: { flex: 1, flexDirection: "row", borderRadius: 16, overflow: "hidden", backgroundColor: SPINE, shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  spine: { width: 12, backgroundColor: SPINE },
  page: { flex: 1, backgroundColor: PAPER, borderTopRightRadius: 14, borderBottomRightRadius: 14, paddingHorizontal: 14, paddingTop: 10, transformOrigin: "left center" },
  rule: { position: "absolute", left: 6, right: 6, top: 6, bottom: 6, borderWidth: 1, borderColor: "rgba(44,74,58,0.22)", borderRadius: 10 },
  footer: { flexDirection: "row", alignItems: "center", minHeight: 44 },
  foot: { flex: 1, flexDirection: "row", alignItems: "center", minHeight: 44, gap: 2 },
  footText: { color: UI.inkSoft, fontSize: 13, fontWeight: "700" },
  pageNo: { color: UI.inkSoft, fontSize: 13, fontWeight: "700" },
  perf: { height: 14, justifyContent: "center", marginVertical: 4 },
  dots: { borderTopWidth: 2, borderStyle: "dotted", borderColor: "rgba(74,69,52,0.45)", marginHorizontal: 4 },
  hole: { position: "absolute", top: 1, width: 12, height: 12, borderRadius: 6, backgroundColor: "rgba(44,74,58,0.35)" },
});
