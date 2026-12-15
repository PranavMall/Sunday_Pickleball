// KEY ART (Skia): chips / portraits and the picker's on-court back view, with
// the key colours recoloured ONCE per look (recolorKeys), never per frame.
import { Atlas, Canvas, Image as SkiaImage, Skia, type SkImage } from "@shopify/react-native-skia";
import React, { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { lookTargets } from "@/src/game/meta/playerLook";
import { disposeLater, recolorKeys } from "@/src/game/render/recolor";
import { decodeModule } from "@/src/game/render/spriteSheets";
import { SPRITE_META } from "@/src/game/render/sprites";

// Small art (chips 96 × 100, portraits 256 × 256) stays decoded for the session.
const small = new Map<number, Promise<SkImage>>();
const decodeSmall = (mod: number) => {
  let p = small.get(mod);
  if (!p) {
    p = decodeModule(mod);
    small.set(mod, p);
    p.catch(() => small.delete(mod));
  }
  return p;
};

function useDecoded(mod: number, keep: boolean): SkImage | null {
  const [img, setImg] = useState<SkImage | null>(null);
  useEffect(() => {
    let alive = true;
    let got: SkImage | null = null;
    (keep ? decodeSmall(mod) : decodeModule(mod))
      .then((i) => {
        got = i;
        if (alive) setImg(i);
        else if (!keep) disposeLater(i);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (!keep) disposeLater(got);
    };
  }, [mod, keep]);
  return img;
}

function useRecoloured(img: SkImage | null, shirt: string): SkImage | null {
  const out = useMemo(() => (img ? recolorKeys(img, lookTargets(shirt)) : null), [img, shirt]);
  useEffect(() => () => {
    if (out && out !== img) disposeLater(out);
  }, [out, img]);
  return out;
}

export function KeyImage({ source, shirt, width, height, testID }: { source: number; shirt: string; width: number; height: number; testID?: string }) {
  const out = useRecoloured(useDecoded(source, true), shirt);
  return (
    <View style={{ width, height }} testID={testID}>
      {out ? (
        <Canvas style={{ width, height }}>
          <SkiaImage image={out} x={0} y={0} width={width} height={height} fit="contain" />
        </Canvas>
      ) : null}
    </View>
  );
}

const STEP_R = SPRITE_META.rows.step_r;
const STEP_L = SPRITE_META.rows.step_l;
const [CW, CH] = SPRITE_META.cell;

// Back view on court: step_r then step_l (8 frames each, ~10 fps) moving
// ~20 pt right then left. Reduce Motion: the still idle frame 0.
export function PlayerOnCourt({ sheet, shirt, width, height, testID }: { sheet: number; shirt: string; width: number; height: number; testID?: string }) {
  const out = useRecoloured(useDecoded(sheet, false), shirt);
  const still = useReducedMotion();
  const [t, setT] = useState(0);
  useEffect(() => {
    if (still) return setT(0);
    const id = setInterval(() => setT((v) => (v + 1) % 16), 100);
    return () => clearInterval(id);
  }, [still]);
  const s = Math.min(width / CW, height / CH) * 0.95;
  const row = still ? SPRITE_META.rows.idle : t < 8 ? STEP_R : STEP_L;
  const col = still ? 0 : t % 8;
  // 0 → +20 over step_r, back to −20 … 0 over step_l (a smooth side-step loop).
  const dx = still ? 0 : 20 * Math.sin((t / 16) * Math.PI * 2);
  const sprites = useMemo(() => [Skia.XYWHRect(col * CW, row * CH, CW, CH)], [col, row]);
  const transforms = useMemo(() => [Skia.RSXform(s, 0, width / 2 - (CW / 2) * s + dx, height - CH * s)], [s, width, height, dx]);
  return (
    <View style={{ width, height }} testID={testID}>
      {out ? (
        <Canvas style={{ width, height }}>
          <Atlas image={out} sprites={sprites} transforms={transforms} />
        </Canvas>
      ) : null}
    </View>
  );
}
