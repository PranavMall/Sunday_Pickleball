// PASSPORT (Release 12 Part C): pure page logic (testable headlessly).
import { countryOf } from "./countries";
import { CAREER_MATCHES, COURT_ORDER, QUICK_PLAY_REWARDS, type CourtId } from "./economyConfig";

export function courtRange(court: CourtId): { first: number; last: number } {
  const ns = CAREER_MATCHES.filter((m) => m.court === court).map((m) => m.number);
  return { first: Math.min(...ns), last: Math.max(...ns) };
}
// A court unlocks when its first Career match becomes playable (Career is linear).
export const courtUnlocked = (court: CourtId, cleared: string[]) => courtRange(court).first <= cleared.length + 1;

export type PassportPage = { kind: "id" } | { kind: "court"; court: CourtId } | { kind: "locked"; courts: CourtId[] };
export function passportPages(cleared: string[]): PassportPage[] {
  const open = COURT_ORDER.filter((c) => courtUnlocked(c, cleared));
  const locked = COURT_ORDER.filter((c) => !courtUnlocked(c, cleared));
  const pages: PassportPage[] = [{ kind: "id" }, ...open.map((court) => ({ kind: "court" as const, court }))];
  for (let i = 0; i < locked.length; i += 4) pages.push({ kind: "locked", courts: locked.slice(i, i + 4) });
  return pages;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "2026-12-10" → "10 Dec 2026"
export const longDate = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
// "2026-12-10" → "10·12·26"
export const stampDate = (k: string) => `${k.slice(8, 10)}·${k.slice(5, 7)}·${k.slice(2, 4)}`;
export const dayKeyFromMs = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => (n < 10 ? "0" : "") + n;
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// Machine-readable strip: P<IND<PRANAV<<SUNDAY<SMASHERS<<< / PB<<<<<<<<IND<101226<<<<<<
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "<").replace(/^<+|<+$/g, "");
const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : s + "<".repeat(n - s.length));
export function codeStrip(country: string, name: string, team: string, joinedAt: string): [string, string] {
  const c3 = countryOf(country).code3;
  const ddmmyy = `${joinedAt.slice(8, 10)}${joinedAt.slice(5, 7)}${joinedAt.slice(2, 4)}`;
  return [pad(`P<${c3}<${clean(name)}<<${clean(team)}`, 34), pad(`PB<<<<<<<<${c3}<${ddmmyy}`, 34)];
}

// Under PLAY A MATCH HERE: Quick Play's pay and the day's paid matches left.
export const quickPlayLine = (paidLeft: number) =>
  paidLeft > 0 ? `vs AI · +${QUICK_PLAY_REWARDS.winCoins} Coins a win · ${paidLeft} of today's ${QUICK_PLAY_REWARDS.dailyCap} left` : "vs AI · Free play today";
