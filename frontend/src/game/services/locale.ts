// PHONE REGION (expo-localization, loaded lazily). The tsx tests (no React
// Native / browser runtime) and any failure → "IN".
declare const require: (id: string) => any;

export function deviceRegion(): string {
  try {
    const rn = typeof navigator !== "undefined" && (navigator as { product?: string }).product === "ReactNative";
    if (!rn && typeof window === "undefined") return "IN";
    const code = require("expo-localization").getLocales?.()?.[0]?.regionCode;
    return typeof code === "string" && /^[A-Za-z]{2}$/.test(code) ? code.toUpperCase() : "IN";
  } catch {
    return "IN";
  }
}
