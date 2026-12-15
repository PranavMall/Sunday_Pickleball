// KEY-COLOUR RECOLOUR (Skia). One RuntimeEffect replaces a pixel within
// KEY_TOLERANCE of a key colour (shirt / shorts / paddle) with its target and
// leaves every other pixel untouched (alpha kept). recolorKeys draws an image
// ONCE through it into an offscreen raster surface and snapshots the result:
// call it when a look changes, never per frame. No runtime effect → the
// image is returned un-recoloured (never a crash).
import { FilterMode, MipmapMode, Skia, TileMode, type SkImage, type SkRuntimeEffect } from "@shopify/react-native-skia";

import { KEY_COLORS, KEY_TOLERANCE, hexRgb, type KeyTargets } from "../meta/playerLook";

const SKSL = `
uniform shader image;
uniform float3 k0; uniform float3 k1; uniform float3 k2;
uniform float3 t0; uniform float3 t1; uniform float3 t2;
uniform float tol;
half4 main(float2 xy) {
  half4 c = image.eval(xy);
  if (c.a < 0.004) { return c; }
  float a = float(c.a);
  float3 rgb = float3(c.rgb) / a;
  float3 o = rgb;
  if (all(lessThanEqual(abs(rgb - k0), float3(tol)))) { o = t0; }
  else if (all(lessThanEqual(abs(rgb - k1), float3(tol)))) { o = t1; }
  else if (all(lessThanEqual(abs(rgb - k2), float3(tol)))) { o = t2; }
  return half4(half3(o * a), c.a);
}`;

let effect: SkRuntimeEffect | null | undefined;
function keyEffect(): SkRuntimeEffect | null {
  if (effect === undefined) {
    try {
      effect = Skia.RuntimeEffect.Make(SKSL) ?? null;
    } catch {
      effect = null;
    }
  }
  return effect;
}

const unit = (hex: string) => hexRgb(hex).map((v) => v / 255);
function uniforms(t: KeyTargets): number[] {
  return [...unit(KEY_COLORS.shirt), ...unit(KEY_COLORS.shorts), ...unit(KEY_COLORS.paddle), ...unit(t.shirt), ...unit(t.shorts), ...unit(t.paddle), KEY_TOLERANCE];
}

export function recolorKeys(image: SkImage, targets: KeyTargets): SkImage {
  const e = keyEffect();
  if (!e) return image;
  try {
    const w = image.width();
    const h = image.height();
    const surface = Skia.Surface.Make(w, h) ?? Skia.Surface.MakeOffscreen(w, h);
    if (!surface) return image;
    const src = image.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Nearest, MipmapMode.None);
    const paint = Skia.Paint();
    paint.setShader(e.makeShaderWithChildren(uniforms(targets), [src]));
    surface.getCanvas().drawRect(Skia.XYWHRect(0, 0, w, h), paint);
    surface.flush();
    const snap = surface.makeImageSnapshot();
    const out = (snap as SkImage & { makeNonTextureImage?: () => SkImage }).makeNonTextureImage?.() ?? snap;
    if (out !== snap) snap.dispose?.();
    surface.dispose?.();
    return out;
  } catch {
    return image;
  }
}

// Dispose a recoloured image a moment later: the Canvas may still draw the
// old one for a frame after the look changes or the screen unmounts.
export function disposeLater(img: SkImage | null | undefined) {
  if (img) setTimeout(() => img.dispose?.(), 1000);
}
