import React from "react";
import { View } from "react-native";
import { Text } from "@/src/ui/Text";

import type { CourtRendererProps } from "./CourtRenderer";

// BROWSER court (Emergent preview / web beta): the CanvasKit WASM must load
// first, so the canvas module mounts only once Skia is initialised. This is the
// ONLY file that imports the Skia web loader; phones use CourtRenderer.tsx.
export function CourtRenderer(props: CourtRendererProps) {
  const [Comp, setComp] = React.useState<React.ComponentType<CourtRendererProps> | null>(null);

  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const web = await import("@shopify/react-native-skia/lib/module/web");
        await web.LoadSkiaWeb({
          locateFile: (file: string) =>
            `https://cdn.jsdelivr.net/npm/canvaskit-wasm@0.41.0/bin/full/${file}`,
        });
        const mod = await import("./GameCanvas");
        if (alive) setComp(() => mod.GameCanvas);
      } catch (e) {
        console.warn("Skia web load failed", e);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!Comp) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#2E3D2A" }}>
        <Text style={{ color: "#FBF6E9", fontSize: 16, opacity: 0.85 }}>Loading court…</Text>
      </View>
    );
  }
  return <Comp key={props.matchKey} {...props} />;
}
