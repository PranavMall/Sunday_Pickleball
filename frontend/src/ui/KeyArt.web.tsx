// Browser (Emergent preview): CanvasKit loads first, then the same Skia code
// path as phones. If it cannot load, the art shows un-recoloured (no crash).
import { Image } from "expo-image";
import React, { useEffect, useState } from "react";
import { View } from "react-native";

import { ensureSkiaWeb } from "@/src/game/render/CourtRenderer.web";

type Mod = typeof import("./skia/KeyArt");
let mod: Mod | null = null;
let failed = false;

function useSkiaArt(): Mod | null | "failed" {
  const [m, setM] = useState<Mod | null | "failed">(mod ?? (failed ? "failed" : null));
  useEffect(() => {
    if (mod || failed) return;
    let alive = true;
    ensureSkiaWeb()
      .then(() => import("./skia/KeyArt"))
      .then((x) => {
        mod = x;
        if (alive) setM(x);
      })
      .catch(() => {
        failed = true;
        if (alive) setM("failed");
      });
    return () => {
      alive = false;
    };
  }, []);
  return m;
}

type ImgProps = { source: number; shirt: string; width: number; height: number; testID?: string };
export function KeyImage(p: ImgProps) {
  const m = useSkiaArt();
  if (m && m !== "failed") return <m.KeyImage {...p} />;
  return (
    <View style={{ width: p.width, height: p.height }} testID={p.testID}>
      {m === "failed" ? <Image source={p.source} style={{ width: p.width, height: p.height }} contentFit="contain" /> : null}
    </View>
  );
}

export function PlayerOnCourt(p: { sheet: number; shirt: string; width: number; height: number; testID?: string }) {
  const m = useSkiaArt();
  if (m && m !== "failed") return <m.PlayerOnCourt {...p} />;
  return <View style={{ width: p.width, height: p.height }} testID={p.testID} />;
}
