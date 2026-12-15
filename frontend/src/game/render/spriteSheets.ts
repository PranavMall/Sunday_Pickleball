// SPRITE SHEET LOADER. Skia's useImage(require(...)) does not decode bundled
// assets in Expo Go, so sheets go through expo-asset: download → local file
// URI → Skia.Data → SkImage. Each decoded sheet is ~3.7 MB, so SheetCache keeps
// only the CURRENT match's set (+ the prefetched next set) and disposes the
// rest; a failed load is retried twice before the placeholder. The status is
// shown in the DEV overlay so a failure is never silent.
import { Asset } from "expo-asset";
import { Skia, type SkImage } from "@shopify/react-native-skia";
import { useEffect, useMemo, useState } from "react";

import { SheetCache } from "./sheetCache";
import { PLAYER_SHEETS } from "./playerAssets";
import { CHARACTER_SHEETS, RIVAL_SHEETS, sheetPrefetch, spriteLoadStatus } from "./sprites";

// "player_<body>_<skin>" → the human's sheet (R12); otherwise character / rival ids.
const modOf = (id: string | undefined): number | undefined => (id ? (id.startsWith("player_") ? PLAYER_SHEETS[id.slice(7)] : undefined) ?? CHARACTER_SHEETS[id] ?? RIVAL_SHEETS[id] : undefined);
const modsOf = (ids: (string | undefined)[]) => ids.map(modOf).filter((m): m is number => m !== undefined);

// Bundled image module → SkImage (also used by the UI's KeyImage).
export async function decodeModule(mod: number): Promise<SkImage> {
  const asset = Asset.fromModule(mod);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (!uri) throw new Error("no asset uri");
  const data = await Skia.Data.fromURI(uri);
  const img = Skia.Image.MakeImageFromEncoded(data);
  if (!img) throw new Error(`decode failed (${uri.split("/").pop()})`);
  return img;
}
const sheets = new SheetCache<SkImage>(decodeModule);

// NEXT MATCH offered: warm the next match's rival sheets.
export function prefetchSheets(ids: (string | undefined)[]) {
  sheets.prefetch(modsOf(ids));
}
sheetPrefetch.run = prefetchSheets;

// A web load failure rejects with a DOM Event, not an Error.
const reasonText = (e: any): string => (e?.message ? String(e.message) : e?.type ? `load error (${e.type})` : String(e));

// Loads the match's sheets by id, in order: player, partner, rival 0, rival 1
// (absent ids → no sheet). `done` turns true once every sheet has loaded or
// failed; a failed sheet falls back to the placeholder for that slot only.
export function useSpriteSheets(ids: (string | undefined)[]) {
  const key = useMemo(() => ids.map((id) => id ?? "").join("|"), [ids]); // pass a memoised list
  const [state, setState] = useState(() => {
    const mods = ids.map(modOf);
    return { sheets: mods.map((m) => (m ? sheets.cache.get(m) ?? null : null)), done: mods.every((m) => !m || sheets.cache.has(m)) };
  });
  useEffect(() => {
    let alive = true;
    const list = key.split("|");
    const mods = list.map(modOf);
    sheets.setCurrent(modsOf(list));
    spriteLoadStatus.text = "sprites: loading";
    Promise.allSettled(mods.map((m) => (m ? sheets.load(m) : Promise.resolve(null)))).then((rs) => {
      const errs: string[] = [];
      const names: string[] = [];
      rs.forEach((r, i) => {
        if (!mods[i]) return;
        const name = list[i].replace(/^rival_/, "");
        names.push(name);
        if (r.status === "rejected") errs.push(`${name}: ${reasonText(r.reason)}`);
      });
      if (!alive) return;
      spriteLoadStatus.text = errs.length ? `sprites: failed – ${errs.join("; ")}` : `sprites: loaded ${names.join(" + ")}`;
      if (errs.length) console.warn("[sprites]", errs.join("; "));
      setState({ sheets: rs.map((r) => (r.status === "fulfilled" ? r.value : null)), done: true });
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return state;
}
