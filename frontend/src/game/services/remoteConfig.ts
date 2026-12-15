// REMOTE CONFIG (Release 12). rc.get(key) returns the ACTIVATED value or the
// code default. Start-up: setDefaults → activate() (applies what was fetched
// last launch) → fetch() in the background, so new values apply at the NEXT
// launch, never mid-match or mid-session. In Expo Go, web and the tsx tests the
// SDK is missing: every key returns its default and nothing throws.
import { analytics } from "./analytics";
import { BUILD_TYPE, loadRemoteConfig } from "./native";

// The defaults are the game's code values (economyConfig reads them through rc.get).
export const RC_DEFAULTS = {
  career_win_coins: 100,
  career_win_fans: 20,
  career_loss_coins: 35,
  quick_win_coins: 40,
  quick_loss_coins: 20,
  quick_daily_cap: 7,
  daily_win_coins: 80,
  human_pressure_matches: "mumbai.district.10,mumbai.district.11,mumbai.district.12",
  qt_sign_cost: 1500,
} as const;
export type RcKey = keyof typeof RC_DEFAULTS;
type RcValue<K extends RcKey> = (typeof RC_DEFAULTS)[K] extends number ? number : string;

// 12 h for store builds, 5 min for internal builds.
export const fetchIntervalMs = (buildType: string) => (buildType === "store" ? 12 * 3600 * 1000 : 5 * 60 * 1000);

// A raw (string) value → the key's type; malformed → the default.
export function parseRc<K extends RcKey>(key: K, raw: string | undefined | null): RcValue<K> {
  const def = RC_DEFAULTS[key];
  if (raw === undefined || raw === null || raw === "") return def as RcValue<K>;
  if (typeof def === "number") {
    const n = Number(raw);
    return (Number.isFinite(n) && n >= 0 ? Math.round(n) : def) as RcValue<K>;
  }
  return raw as RcValue<K>;
}

class RemoteConfig {
  private active: Partial<Record<RcKey, string>> = {};
  private started = false;

  get<K extends RcKey>(key: K): RcValue<K> {
    return parseRc(key, this.active[key]);
  }
  // A comma list key → trimmed, non-empty entries.
  list(key: "human_pressure_matches"): string[] {
    return this.get(key).split(",").map((s) => s.trim()).filter(Boolean);
  }
  // Tests only: pretend these values were activated.
  setActiveForTest(v: Partial<Record<RcKey, string>>) {
    this.active = { ...v };
  }

  // Resolves once the last fetch is activated (or immediately without the SDK).
  async init(): Promise<void> {
    if (this.started) return;
    this.started = true;
    const m = loadRemoteConfig();
    if (!m?.getRemoteConfig) return;
    let activated = false;
    let r: any;
    try {
      r = m.getRemoteConfig();
      const defs: Record<string, string | number> = { ...RC_DEFAULTS };
      // v27 modular: defaults / settings are instance mutations (awaitable).
      await r.setDefaults(defs);
      await r.setConfigSettings({ minimumFetchIntervalMillis: fetchIntervalMs(BUILD_TYPE) });
      activated = !!(await m.activate(r));
      const all = m.getAll(r) ?? {};
      for (const k of Object.keys(RC_DEFAULTS) as RcKey[]) {
        const v = all[k]?.asString?.();
        if (typeof v === "string") this.active[k] = v;
      }
    } catch {
      // defaults stay
    }
    // Background fetch; applied by the next launch's activate().
    (async () => {
      let ok = false;
      try {
        if (r) {
          await m.fetchConfig(r);
          ok = true;
        }
      } catch {
        ok = false;
      }
      analytics.track("rc_fetch", { ok: ok ? 1 : 0, activated: activated ? 1 : 0 });
    })();
  }
}

export const rc = new RemoteConfig();
