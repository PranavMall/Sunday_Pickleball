// YOUR PLAYER (Release 12 Part B): bodies, skins, shirt colours and the key
// colours the art carries. Pure data + pure helpers (no React / Skia), so the
// recolour maths is testable headlessly; render/recolor.ts mirrors KEY_COLORS
// and KEY_TOLERANCE in its shader.
export type BodyId = "man1" | "woman1" | "man2" | "woman2";
export type SkinId = "fair" | "wheatish" | "medium" | "dark";

export const PLAYER_BODIES: { id: BodyId; skins: [SkinId, SkinId, SkinId] }[] = [
  { id: "man1", skins: ["fair", "wheatish", "dark"] },
  { id: "woman1", skins: ["fair", "medium", "dark"] },
  { id: "man2", skins: ["fair", "wheatish", "medium"] },
  { id: "woman2", skins: ["wheatish", "medium", "dark"] },
];
export const bodyDef = (id: string) => PLAYER_BODIES.find((b) => b.id === id) ?? PLAYER_BODIES[1];
export const lookKey = (body: string, skin: string) => `${body}_${skin}`;
// Every body × skin file pair (sheet / chip / portrait share this key).
export const LOOK_KEYS = PLAYER_BODIES.flatMap((b) => b.skins.map((s) => lookKey(b.id, s)));

export const SHIRT_COLORS: { id: string; hex: string }[] = [
  { id: "blue", hex: "#2F6FDE" },
  { id: "red", hex: "#D9483B" },
  { id: "teal", hex: "#1FA39A" },
  { id: "orange", hex: "#F28C28" },
  { id: "purple", hex: "#7B4FC9" },
  { id: "yellow", hex: "#F2C230" },
  { id: "green", hex: "#2E9E4F" },
  { id: "black", hex: "#2B2B2B" },
];
export const shirtHex = (id: string) => (SHIRT_COLORS.find((c) => c.id === id) ?? SHIRT_COLORS[2]).hex;
// Until the R13 Locker: navy shorts, cream paddle face.
export const SHORTS_COLOR = "#1F2F4A";
export const PADDLE_COLOR = "#F3E6C8";
export const SKIN_SWATCH: Record<SkinId, string> = { fair: "#F4CCA4", wheatish: "#E3A874", medium: "#C4824E", dark: "#8C5834" };

// The flat key colours in every player sheet / chip / portrait.
export const KEY_COLORS = { shirt: "#E0218A", shorts: "#00B7EB", paddle: "#A6E22E" } as const;
export const KEY_TOLERANCE = 0.02; // per channel, 0–1
export type KeyTargets = { shirt: string; shorts: string; paddle: string };
export const lookTargets = (shirt: string): KeyTargets => ({ shirt: shirtHex(shirt), shorts: SHORTS_COLOR, paddle: PADDLE_COLOR });

export const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const KEYS_ORDER = ["shirt", "shorts", "paddle"] as const;

// The shader's rule on RGBA bytes: a pixel within KEY_TOLERANCE of a key colour
// takes that key's target; every other pixel (and alpha) is left untouched.
export function recolorPixels(rgba: Uint8Array | Uint8ClampedArray | number[], targets: KeyTargets): Uint8Array {
  const out = Uint8Array.from(rgba);
  const keys = KEYS_ORDER.map((k) => hexRgb(KEY_COLORS[k]));
  const tg = KEYS_ORDER.map((k) => hexRgb(targets[k]));
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    for (let k = 0; k < 3; k++) {
      const c = keys[k];
      if (Math.abs(out[i] - c[0]) / 255 <= KEY_TOLERANCE && Math.abs(out[i + 1] - c[1]) / 255 <= KEY_TOLERANCE && Math.abs(out[i + 2] - c[2]) / 255 <= KEY_TOLERANCE) {
        out[i] = tg[k][0];
        out[i + 1] = tg[k][1];
        out[i + 2] = tg[k][2];
        break;
      }
    }
  }
  return out;
}

// The save's player (written only on LET'S PLAY / SAVE).
export interface PlayerLook {
  body: BodyId;
  skin: SkinId;
  shirt: string;
  country: string; // ISO alpha-2
  joinedAt: string; // local date "YYYY-MM-DD"
  chosen: boolean;
}
export const DEFAULT_BODY: BodyId = "woman1";
export const DEFAULT_SKIN: SkinId = "medium";
export const DEFAULT_SHIRT = "teal";

export function sanitisePlayer(v: unknown, base: PlayerLook, isCountry: (c: unknown) => boolean): PlayerLook {
  const p = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const body = PLAYER_BODIES.some((b) => b.id === p.body) ? (p.body as BodyId) : base.body;
  const skins = bodyDef(body).skins as string[];
  const skin = skins.includes(p.skin as string) ? (p.skin as SkinId) : skins.includes(base.skin) ? base.skin : (skins[0] as SkinId);
  return {
    body,
    skin,
    shirt: SHIRT_COLORS.some((c) => c.id === p.shirt) ? (p.shirt as string) : base.shirt,
    country: isCountry(p.country) ? String(p.country).toUpperCase() : base.country,
    joinedAt: typeof p.joinedAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.joinedAt) ? p.joinedAt : base.joinedAt,
    chosen: p.chosen === true,
  };
}

export function randomLook(rand: () => number = Math.random): { body: BodyId; skin: SkinId; shirt: string } {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length) % a.length];
  const b = pick(PLAYER_BODIES);
  return { body: b.id, skin: pick(b.skins), shirt: pick(SHIRT_COLORS).id };
}

// The match's human sprite: the chosen sheet + shirt (read at match start).
export const humanLookOf = (player: Pick<PlayerLook, "body" | "skin" | "shirt"> | null | undefined) =>
  player ? { sheet: `player_${lookKey(player.body, player.skin)}`, shirt: player.shirt } : { sheet: `player_${lookKey(DEFAULT_BODY, DEFAULT_SKIN)}`, shirt: DEFAULT_SHIRT };

// When the picker opens by itself: a fresh install ("first"), or a save from
// before R12 with a name but no chosen look ("existing", once). Never again
// after LET'S PLAY / SAVE.
export function pickerOpenMode(identitySet: boolean, player: Pick<PlayerLook, "chosen"> | null | undefined): "first" | "existing" | null {
  if (!identitySet) return "first";
  return player && !player.chosen ? "existing" : null;
}
