// Pure search over the buyer/seller guide content (no imports from guideData so it can be tested in plain node).
export interface SearchableStep { id: string; title: string; summary: string; points?: string[]; avoid?: string[] }
export interface SearchableSection { id: string; title: string; steps: SearchableStep[] }
export type GuideAudience = 'buyer' | 'seller';

export interface GuideHit {
  id: string;
  title: string;
  summary: string;
  section: string;
  audience: GuideAudience;
  /** In-site path with the step anchor, e.g. /sitemap?tab=buyer#b-cart */
  to: string;
  score: number;
}

const words = (q: string) =>
  q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length >= 2);

/** Every typed word must appear somewhere in the step (partial words are fine). Title counts most. */
export function searchGuides(
  query: string,
  sources: { audience: GuideAudience; sections: SearchableSection[] }[],
  limit = 6,
): GuideHit[] {
  const ws = words(query);
  if (ws.length === 0) return [];
  const hits: GuideHit[] = [];
  for (const { audience, sections } of sources) {
    for (const sec of sections) {
      for (const st of sec.steps) {
        const title = st.title.toLowerCase();
        const summary = st.summary.toLowerCase();
        const body = [...(st.points ?? []), ...(st.avoid ?? [])].join(' ').toLowerCase();
        let score = 0;
        let all = true;
        for (const w of ws) {
          const s = (title.includes(w) ? 3 : 0) + (summary.includes(w) ? 2 : 0) + (body.includes(w) ? 1 : 0);
          if (s === 0) { all = false; break; }
          score += s;
        }
        if (all) hits.push({ id: st.id, title: st.title, summary: st.summary, section: sec.title, audience, to: `/sitemap?tab=${audience}#${st.id}`, score });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
