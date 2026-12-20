/** Last known Studio flags so People / Office / Settings don’t flicker on open. */

const KEY = "letterdue-studio-flags";

export type StudioFlags = {
  role: "owner" | "member" | null;
  sharePeople: boolean;
  payoutMode: "firm" | "each" | null;
};

const EMPTY: StudioFlags = { role: null, sharePeople: false, payoutMode: null };

export function readStudioFlags(): StudioFlags {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<StudioFlags>;
    const payoutMode = parsed.payoutMode === "each" || parsed.payoutMode === "firm" ? parsed.payoutMode : null;
    return {
      role: parsed.role === "owner" || parsed.role === "member" ? parsed.role : null,
      sharePeople: payoutMode === "firm" || (payoutMode !== "each" && Boolean(parsed.sharePeople)),
      payoutMode,
    };
  } catch {
    return EMPTY;
  }
}

export function writeStudioFlags(next: StudioFlags) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function rememberStudio(
  studio: { role?: string; sharePeople?: boolean; payoutMode?: "firm" | "each" } | null | undefined,
) {
  const payoutMode = studio?.payoutMode === "each" ? "each" : studio ? "firm" : null;
  writeStudioFlags({
    role: studio?.role === "owner" || studio?.role === "member" ? studio.role : null,
    sharePeople: payoutMode === "firm",
    payoutMode,
  });
}
