// YOUR PLAYER's art (Release 12), keyed by lookKey(body, skin) = "<body>_<skin>".
// Sheets: back view, SPRITE_META layout. Chips: the idle frame (picker).
// Portraits: 256 × 256. All carry the KEY_COLORS (recoloured once by recolor.ts).
export const PLAYER_SHEETS: Record<string, number> = {
  man1_fair: require("@/assets/images/player_man1_fair.png"),
  man1_wheatish: require("@/assets/images/player_man1_wheatish.png"),
  man1_dark: require("@/assets/images/player_man1_dark.png"),
  woman1_fair: require("@/assets/images/player_woman1_fair.png"),
  woman1_medium: require("@/assets/images/player_woman1_medium.png"),
  woman1_dark: require("@/assets/images/player_woman1_dark.png"),
  man2_fair: require("@/assets/images/player_man2_fair.png"),
  man2_wheatish: require("@/assets/images/player_man2_wheatish.png"),
  man2_medium: require("@/assets/images/player_man2_medium.png"),
  woman2_wheatish: require("@/assets/images/player_woman2_wheatish.png"),
  woman2_medium: require("@/assets/images/player_woman2_medium.png"),
  woman2_dark: require("@/assets/images/player_woman2_dark.png"),
};
export const PLAYER_CHIPS: Record<string, number> = {
  man1_fair: require("@/assets/images/chip_man1_fair.png"),
  man1_wheatish: require("@/assets/images/chip_man1_wheatish.png"),
  man1_dark: require("@/assets/images/chip_man1_dark.png"),
  woman1_fair: require("@/assets/images/chip_woman1_fair.png"),
  woman1_medium: require("@/assets/images/chip_woman1_medium.png"),
  woman1_dark: require("@/assets/images/chip_woman1_dark.png"),
  man2_fair: require("@/assets/images/chip_man2_fair.png"),
  man2_wheatish: require("@/assets/images/chip_man2_wheatish.png"),
  man2_medium: require("@/assets/images/chip_man2_medium.png"),
  woman2_wheatish: require("@/assets/images/chip_woman2_wheatish.png"),
  woman2_medium: require("@/assets/images/chip_woman2_medium.png"),
  woman2_dark: require("@/assets/images/chip_woman2_dark.png"),
};
export const PLAYER_PORTRAITS: Record<string, number> = {
  man1_fair: require("@/assets/images/portrait_player_man1_fair.png"),
  man1_wheatish: require("@/assets/images/portrait_player_man1_wheatish.png"),
  man1_dark: require("@/assets/images/portrait_player_man1_dark.png"),
  woman1_fair: require("@/assets/images/portrait_player_woman1_fair.png"),
  woman1_medium: require("@/assets/images/portrait_player_woman1_medium.png"),
  woman1_dark: require("@/assets/images/portrait_player_woman1_dark.png"),
  man2_fair: require("@/assets/images/portrait_player_man2_fair.png"),
  man2_wheatish: require("@/assets/images/portrait_player_man2_wheatish.png"),
  man2_medium: require("@/assets/images/portrait_player_man2_medium.png"),
  woman2_wheatish: require("@/assets/images/portrait_player_woman2_wheatish.png"),
  woman2_medium: require("@/assets/images/portrait_player_woman2_medium.png"),
  woman2_dark: require("@/assets/images/portrait_player_woman2_dark.png"),
};
