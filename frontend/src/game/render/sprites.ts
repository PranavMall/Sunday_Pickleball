// CHARACTER SPRITES (render only). Adding a character = one sheet file + one
// line in CHARACTER_SHEETS. Every sheet shares SPRITE_META (768 × 1200, 8 × 12
// cells of 96 × 100, feet point (48, 99), body 64 px tall).
export const SPRITE_META = {
  cell: [96, 100],
  cols: 8,
  feet: [48, 99],
  body_px: 64,
  rows: { idle: 0, run_fwd: 1, run_back: 2, step_r: 3, step_l: 4, forehand: 5, backhand: 6, lob: 7, smash: 8, serve: 9, celebrate: 10, disappointed: 11 },
  contact_frame: { forehand: 3, backhand: 3, lob: 3, smash: 4, serve: 4 },
} as const;

export type SpriteRow = keyof typeof SPRITE_META.rows;
export type StrokeRow = keyof typeof SPRITE_META.contact_frame;

// Back-view sheets of the player's team (near side). Rivals have none yet.
export const PLAYER_CHARACTER_ID = "qt";
export const CHARACTER_SHEETS: Record<string, number> = {
  qt: require("@/assets/images/player_qt_back.png"),
  anli: require("@/assets/images/partner_anli_back.png"),
  upsi: require("@/assets/images/partner_upsi_back.png"),
  matz: require("@/assets/images/partner_matz_back.png"),
};

// Front-view rival sheets (team colours baked in), keyed by file name.
export const RIVAL_SHEETS: Record<string, number> = {
  rival_man1_ban: require("@/assets/images/rival_man1_ban.png"),
  rival_woman1_ban: require("@/assets/images/rival_woman1_ban.png"),
  rival_man2_dad: require("@/assets/images/rival_man2_dad.png"),
  rival_woman1_dad: require("@/assets/images/rival_woman1_dad.png"),
  rival_upsi_front: require("@/assets/images/rival_upsi_front.png"),
  rival_man1_col: require("@/assets/images/rival_man1_col.png"),
  rival_man2_col: require("@/assets/images/rival_man2_col.png"),
  rival_woman1_and: require("@/assets/images/rival_woman1_and.png"),
  rival_woman2_and: require("@/assets/images/rival_woman2_and.png"),
  rival_matz_front: require("@/assets/images/rival_matz_front.png"),
  rival_woman2_juh: require("@/assets/images/rival_woman2_juh.png"),
  rival_man1_juh: require("@/assets/images/rival_man1_juh.png"),
  rival_man2_wor: require("@/assets/images/rival_man2_wor.png"),
  rival_woman1_wor: require("@/assets/images/rival_woman1_wor.png"),
  rival_man1_nas: require("@/assets/images/rival_man1_nas.png"),
  rival_woman2_nas: require("@/assets/images/rival_woman2_nas.png"),
  rival_man2_tri: require("@/assets/images/rival_man2_tri.png"),
  rival_woman1_tri: require("@/assets/images/rival_woman1_tri.png"),
  rival_man1_sat: require("@/assets/images/rival_man1_sat.png"),
  rival_man2_sat: require("@/assets/images/rival_man2_sat.png"),
  rival_woman1_pan: require("@/assets/images/rival_woman1_pan.png"),
  rival_woman2_pan: require("@/assets/images/rival_woman2_pan.png"),
  rival_man1_pun: require("@/assets/images/rival_man1_pun.png"),
  rival_woman1_pun: require("@/assets/images/rival_woman1_pun.png"),
  rival_woman2_gat: require("@/assets/images/rival_woman2_gat.png"),
  rival_man2_gat: require("@/assets/images/rival_man2_gat.png"),
  rival_qt_front: require("@/assets/images/rival_qt_front.png"),
};

// Stage trophies (pop-up + Home Career card).
export const TROPHY_BY_STAGE: Record<string, number> = {
  community: require("@/assets/images/trophy_community_cup.webp"),
  local: require("@/assets/images/trophy_mumbai.webp"),
  tour: require("@/assets/images/trophy_district_cup.webp"),
  district: require("@/assets/images/trophy_maharashtra_championship.webp"),
};

// Partner faces (Badge shows them on the partner colour, cropped to a circle).
export const PORTRAITS: Record<string, number> = {
  anli: require("@/assets/images/portrait_anli.png"),
  upsi: require("@/assets/images/portrait_upsi.png"),
  matz: require("@/assets/images/portrait_matz.png"),
  qt: require("@/assets/images/portrait_qt.png"),
};

// Sheet load status, read by the DEV overlay (kept here, outside the Skia
// module, so match.tsx can read it before Skia loads on web).
export const spriteLoadStatus = { text: "sprites: loading" };
// Court background status (GameCanvas), shown next to the sprites line.
export const courtLoadStatus = { text: "court: loading" };
// Set by spriteSheets (Skia side) on load; match.tsx calls it without importing Skia.
export const sheetPrefetch: { run: ((ids: (string | undefined)[]) => void) | null } = { run: null };

// Rival faces for the match talk (144 × 144, cut from each rival's sheet):
// look rival_<x> → face_<x>.png.
export const FACES: Record<string, number> = {
  face_man1_ban: require("@/assets/images/face_man1_ban.png"),
  face_woman1_ban: require("@/assets/images/face_woman1_ban.png"),
  face_man2_dad: require("@/assets/images/face_man2_dad.png"),
  face_woman1_dad: require("@/assets/images/face_woman1_dad.png"),
  face_man1_col: require("@/assets/images/face_man1_col.png"),
  face_man2_col: require("@/assets/images/face_man2_col.png"),
  face_woman1_and: require("@/assets/images/face_woman1_and.png"),
  face_woman2_and: require("@/assets/images/face_woman2_and.png"),
  face_woman2_juh: require("@/assets/images/face_woman2_juh.png"),
  face_man1_juh: require("@/assets/images/face_man1_juh.png"),
  face_man2_wor: require("@/assets/images/face_man2_wor.png"),
  face_woman1_wor: require("@/assets/images/face_woman1_wor.png"),
  face_man1_nas: require("@/assets/images/face_man1_nas.png"),
  face_woman2_nas: require("@/assets/images/face_woman2_nas.png"),
  face_man2_tri: require("@/assets/images/face_man2_tri.png"),
  face_woman1_tri: require("@/assets/images/face_woman1_tri.png"),
  face_man1_sat: require("@/assets/images/face_man1_sat.png"),
  face_man2_sat: require("@/assets/images/face_man2_sat.png"),
  face_woman1_pan: require("@/assets/images/face_woman1_pan.png"),
  face_woman2_pan: require("@/assets/images/face_woman2_pan.png"),
  face_man1_pun: require("@/assets/images/face_man1_pun.png"),
  face_woman1_pun: require("@/assets/images/face_woman1_pun.png"),
  face_woman2_gat: require("@/assets/images/face_woman2_gat.png"),
  face_man2_gat: require("@/assets/images/face_man2_gat.png"),
  face_qt: require("@/assets/images/face_qt.png"),
};
export const faceKeyOf = (look: string) => (look === "rival_qt_front" ? "face_qt" : look.replace(/^rival_/, "face_"));
// Partner faces (Badge): a portrait that fails is recorded here and shown in
// the DEV overlay under the sprite line — never a silent fallback.
const faceFails: Record<string, string> = {};
export const portraitLoadStatus = {
  text: "faces: ok",
  fail(id: string, reason: string) {
    faceFails[id] = reason;
    this.text = `faces: failed – ${Object.entries(faceFails).map(([k, r]) => `${k}: ${r}`).join("; ")}`;
  },
};

// On-court size: k = 2.38 × pxPerFoot × 1.3 / body_px.
export const SPRITE_SCALE = (2.38 * 1.3) / SPRITE_META.body_px;
