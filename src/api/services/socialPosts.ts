import client from '../client';

export type SocialLang = 'en' | 'ur' | 'roman_ur' | 'pa' | 'ps' | 'sd' | 'bal';
export type SocialPlatform = 'facebook' | 'instagram';
export type SocialSubjectType = 'product' | 'sale' | 'store' | 'category' | 'academy' | 'brand';
export type SocialGoal = 'new_arrival' | 'sale' | 'bestseller' | 'back_to_school' | 'occasion' | 'testimonial' | 'educational_tip' | 'giveaway' | 'brand';
export type SocialTone = 'friendly' | 'premium' | 'urgent' | 'islamic' | 'playful';
export type SocialFormat = 'ig_square' | 'ig_portrait' | 'story' | 'fb_feed' | 'fb_square';
export type SocialTemplate = 'premium' | 'tinted' | 'sale' | 'islamic' | 'collage' | 'quote' | 'minimal';
export type SocialStatus = 'draft' | 'ready' | 'posted';

/** Edudeen's own pages (admin) or one store (seller dashboard). */
export type SocialScope = { kind: 'platform' } | { kind: 'store'; storeId: string };

export interface ProductFact {
  id: string; name: string; url: string; image: string | null; imageFit: 'cover' | 'contain';
  storeName: string | null; categoryName: string | null; currency: string | null; price: number | null;
  originalPrice: number | null; discountPercent: number | null; inStock: boolean; rating: number | null; ratingCount: number;
  author: string | null; classRange: string | null;
}

export interface SocialFacts {
  subjectType: SocialSubjectType; title: string; path: string; products: ProductFact[];
  storeName: string | null; storeLogo: string | null;
  sale: { name: string; discountLabel: string | null; discountPercent: number | null; endsAt: string | null } | null;
  description: string | null; customNote: string | null;
}

export interface SocialContent {
  lang: SocialLang; headline: string; subline: string; captionFacebook: string; captionInstagram: string;
  hashtags: string[]; cta: string; altText: string; nativeReviewRecommended: boolean; factWarnings: string[];
  links: Partial<Record<SocialPlatform, string>>;
}

export interface SocialDesign {
  template: SocialTemplate;
  formats?: SocialFormat[];
  options?: { showPrice?: boolean; showLogo?: boolean; showUrl?: boolean; accent?: string };
}

export interface SocialPost {
  _id: string; ownerType: 'platform' | 'store'; storeId: string | null; title: string;
  subject: { type: SocialSubjectType; ids: string[]; label?: string | null };
  goal: SocialGoal | null; tone: SocialTone | null; platforms: SocialPlatform[]; languages: SocialLang[];
  content: SocialContent[]; facts: SocialFacts | null; design: SocialDesign | null; status: SocialStatus;
  postings: { platform: SocialPlatform; url: string | null; postedAt: string; by: string | null }[];
  createdAt: string; updatedAt: string;
}

export interface SocialIdea {
  id: string; kind: string; score: number; title: string; reason: string;
  subject: { type: SocialSubjectType; ids: string[] }; goal: SocialGoal; tone: SocialTone; template: SocialTemplate;
  occasion?: string; preview?: { image: string; imageFit: 'cover' | 'contain' };
}

export interface SocialSuggestions {
  ideas: SocialIdea[];
  occasions: { key: string; name: string; start: string; end: string; daysUntil: number; active: boolean; estimated: boolean; idea: string }[];
  postingTimes: { note: string; slots: { days: string; time: string; why: string }[] };
  weeklyMix: { day: string; goal: SocialGoal; idea: string }[];
}

export interface GenerateInput {
  subject: { type: SocialSubjectType; ids: string[] };
  goal: SocialGoal; tone: SocialTone; platforms: SocialPlatform[]; languages: SocialLang[];
  includePrice?: boolean; includeCta?: boolean; occasion?: string; customNote?: string;
}

export interface GenerateResult {
  facts: SocialFacts; links: Partial<Record<SocialPlatform, string>>; content: SocialContent[];
  failed: { lang: SocialLang; reason: string }[]; creditsPerLanguage: number; isSample?: boolean; sampleNotice?: string;
}

export interface SavePostInput {
  title?: string; subject?: { type: SocialSubjectType; ids: string[] }; goal?: SocialGoal; tone?: SocialTone;
  platforms?: SocialPlatform[]; content?: Partial<SocialContent>[]; design?: SocialDesign; status?: 'draft' | 'ready';
}

type Res<T> = { success: boolean; data: T };

const base = (s: SocialScope) => (s.kind === 'platform' ? '/api/admin/marketing/social-posts' : `/api/marketing/${s.storeId}/social-posts`);
const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null));
/** The server keeps only the fields it can trust from the client. */
const forSave = (c: Partial<SocialContent>) => ({
  lang: c.lang, headline: c.headline, subline: c.subline, captionFacebook: c.captionFacebook, captionInstagram: c.captionInstagram,
  hashtags: c.hashtags, cta: c.cta, altText: c.altText,
});

export function socialApi(scope: SocialScope) {
  const b = base(scope);
  return {
    suggestions: () => client.get<never, Res<SocialSuggestions>>(`${b}/suggestions`),
    subjects: (type: SocialSubjectType, q?: string) =>
      client.get<never, Res<{ id: string; label: string; image?: string | null; imageFit?: 'cover' | 'contain'; detail?: string }[]>>(`${b}/subjects`, { params: clean({ type, q }) }),
    generate: (input: GenerateInput) => client.post<never, Res<GenerateResult>>(`${b}/generate`, input, { timeout: 180_000 }),
    list: (p: { status?: SocialStatus; q?: string; page?: number }) => client.get<never, Res<{ items: SocialPost[]; total: number; page: number; limit: number }>>(b, { params: clean(p) }),
    get: (id: string) => client.get<never, Res<SocialPost>>(`${b}/${id}`),
    create: (input: SavePostInput) => client.post<never, Res<SocialPost>>(b, { ...input, content: input.content?.map(forSave) }),
    update: (id: string, input: SavePostInput) => client.patch<never, Res<SocialPost>>(`${b}/${id}`, { ...input, content: input.content?.map(forSave) }),
    refreshFacts: (id: string) => client.post<never, Res<SocialPost>>(`${b}/${id}/refresh-facts`, {}),
    duplicate: (id: string) => client.post<never, Res<SocialPost>>(`${b}/${id}/duplicate`, {}),
    markPosted: (id: string, body: { platform: SocialPlatform; url?: string; postedAt?: string }) => client.post<never, Res<SocialPost>>(`${b}/${id}/posted`, clean(body)),
    remove: (id: string) => client.delete<never, Res<{ deleted: boolean }>>(`${b}/${id}`),
  };
}
