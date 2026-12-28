/**
 * Suggests a "Resource type" from a digital product's title (and tags). Pure and advisory only: the seller sees
 * "Use <type>?" and decides. First rule that matches wins, so order goes from most specific to most general.
 * Values mirror the API (constants/resourceTypes.ts).
 */
const RULES: { value: string; re: RegExp }[] = [
  { value: 'flashcards',    re: /\bflash\s*-?\s*cards?\b/i },
  { value: 'past_paper',    re: /\b(past|solved|model|guess|sample)\s*-?\s*papers?\b|\bpastpapers?\b|\bexam\s+papers?\b/i },
  { value: 'notes',         re: /\bnotes\b|\bhandouts?\b/i },
  { value: 'worksheet',     re: /\bwork\s*-?\s*sheets?\b|\b(practice|activity)\s+sheets?\b/i },
  { value: 'printable',     re: /\bprintables?\b|\bcolou?ring\s+(pages?|sheets?)\b|\btracing\b/i },
  { value: 'unit_plan',     re: /\bunit\s+plans?\b|\bscheme\s+of\s+work\b|\byearly\s+plan\b/i },
  { value: 'lesson',        re: /\blesson\s+plans?\b|\blessons?\b/i },
  { value: 'presentation',  re: /\bpresentations?\b|\bslides?\b|\bpower\s*-?\s*point\b|\bppt\b/i },
  { value: 'chart_poster',  re: /\bcharts?\b|\bposters?\b/i },
  { value: 'certificate',   re: /\bcertificates?\b|\bawards?\b/i },
  { value: 'planner',       re: /\bplanners?\b|\btemplates?\b|\btimetables?\b|\bchecklists?\b/i },
  { value: 'assessment',    re: /\bassessments?\b|\btests?\b|\bexams?\b|\brevision\b/i },
  { value: 'activity_game', re: /\bgames?\b|\bquiz(zes)?\b|\bactivit(y|ies)\b|\bpuzzles?\b|\bcrosswords?\b|\bbingo\b/i },
  { value: 'book_ebook',    re: /\be\s*-?\s*books?\b/i },
];

export function suggestResourceType(title: string | undefined | null, tags?: readonly string[] | null): string | null {
  const text = `${title ?? ''} ${(tags ?? []).join(' ')}`.trim();
  if (text.length < 3) return null;
  return RULES.find(r => r.re.test(text))?.value ?? null;
}
