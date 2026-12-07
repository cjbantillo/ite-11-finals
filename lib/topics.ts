export const TOPICS: Record<number, { name: string; short: string; nav: string; title: string }> = {
  5: { name: "Linear & Quadratic Equations", short: "Equations", nav: "5 · Equations", title: "Topic 5 · Linear and Quadratic Equations" },
  6: { name: "Systems of Equations & Matrices", short: "Systems & Matrices", nav: "6 · Systems & Matrices", title: "Topic 6 · Systems of Equations and Matrices" },
  7: { name: "Graphing & Functions", short: "Graphs & Functions", nav: "7 · Graphs & Functions", title: "Topic 7 · Graphing and Functions" },
  8: { name: "Limits & Derivatives", short: "Limits & Derivatives", nav: "8 · Limits & Derivatives", title: "Topic 8 · Limits and Derivatives" },
};
export const TOPIC_NUMBERS = [5, 6, 7, 8];

export const pct = (s: number | null | undefined, t: number | null | undefined) => (t ? Math.round((100 * (s || 0)) / t) : 0);

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";

export const fmtDuration = (a: string | null | undefined, b: string | null | undefined) => {
  if (!a || !b) return "—";
  const m = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
  return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min";
};
