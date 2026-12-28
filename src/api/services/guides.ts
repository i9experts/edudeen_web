import client from '../client';

/** SEO guide pages (/guides/:slug). Text is "markdown-lite": paragraphs, "- " bullets, **bold**, [label](/internal-path). */

export interface GuideSection { heading: string; body: string }
export interface GuideFaq { q: string; a: string }
export interface GuidePicks { categorySlugs: string[]; classFrom: string | null; classTo: string | null; keywords: string[]; limit: number }
export interface GuidePick { name: string; slug: string; image: string | null; price: number | null; currency: string; store: string; storeSlug: string; rating: number; ratings: number }
export interface GuideLink { label: string; path: string }

export interface PublicGuide {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  sections: GuideSection[];
  faqs: GuideFaq[];
  keywords: string[];
  targetKeyword: string;
  publishedAt: string | null;
  updatedAt: string | null;
  status: 'draft' | 'published';
  classRange: string | null;
  picks: GuidePick[];
  pickTotal: number;
  links: GuideLink[];
  related: { slug: string; title: string }[];
  kind?: 'guide' | 'post';
  coverImage?: string | null;
  authorName?: string | null;
  excerpt?: string;
  category?: string | null;
  /** Blog posts only: 'seller' shows the "Start selling on Edudeen" card under the post. Missing = none. */
  ctaType?: 'none' | 'seller';
}
export interface GuideListItem { slug: string; title: string; summary: string; updatedAt: string | null; classRange: string | null; coverImage?: string | null; authorName?: string | null; category?: string | null; publishedAt?: string | null }

export const apiGuides = () => client.get<never, { success: boolean; data: GuideListItem[] }>('/api/guides');
export const apiBlogPosts = () => client.get<never, { success: boolean; data: GuideListItem[] }>('/api/guides', { params: { kind: 'post' } });
export const apiBlogPost = (slug: string) => client.get<never, { success: boolean; data: PublicGuide }>(`/api/guides/${encodeURIComponent(slug)}`, { params: { kind: 'post' } });
export const apiGuide = (slug: string) => client.get<never, { success: boolean; data: PublicGuide }>(`/api/guides/${encodeURIComponent(slug)}`);
export const apiGuidesForBrowse = (cls: string, subject?: string | null) =>
  client.get<never, { success: boolean; data: { slug: string; title: string; summary: string }[] }>('/api/guides/for-browse', { params: { class: cls, ...(subject ? { subject } : {}) } });

// ── admin ───────────────────────────────────────────────────────────────────

export interface AdminGuide {
  _id: string;
  slug: string;
  title: string;
  topic: string;
  metaTitle: string;
  metaDescription: string;
  targetKeyword: string;
  keywords: string[];
  intro: string;
  sections: GuideSection[];
  faqs: GuideFaq[];
  picks: GuidePicks;
  status: 'draft' | 'published';
  publishedAt: string | null;
  contentUpdatedAt: string | null;
  aiDraftedAt: string | null;
  updatedAt: string;
  words: number;
  problems: string[];
  classRange: string | null;
  kind?: 'guide' | 'post';
  coverImage?: string | null;
  authorName?: string | null;
  excerpt?: string;
  category?: string | null;
  ctaType?: 'none' | 'seller';
}
export type GuideEdit = Partial<Pick<AdminGuide, 'slug' | 'title' | 'topic' | 'metaTitle' | 'metaDescription' | 'targetKeyword' | 'keywords' | 'intro' | 'sections' | 'faqs' | 'picks' | 'coverImage' | 'authorName' | 'excerpt' | 'category' | 'ctaType'>> & { kind?: 'guide' | 'post' };

const A = '/api/admin/seo/guides';
export const apiAdminGuides = () => client.get<never, { success: boolean; data: { guides: AdminGuide[]; aiAvailable: boolean } }>(A);
export const apiAdminGuide = (id: string) =>
  client.get<never, { success: boolean; data: { guide: AdminGuide; picks: GuidePick[]; pickTotal: number; links: GuideLink[] } }>(`${A}/${id}`);
export const apiAdminGuidePreview = (id: string) => client.get<never, { success: boolean; data: PublicGuide }>(`${A}/${id}/preview`);
export const apiAdminGuideCreate = (body: GuideEdit) => client.post<never, { success: boolean; data: AdminGuide }>(A, body);
export const apiAdminGuideUpdate = (id: string, body: GuideEdit) => client.patch<never, { success: boolean; data: AdminGuide }>(`${A}/${id}`, body);
export const apiAdminGuideDelete = (id: string) => client.delete<never, { success: boolean }>(`${A}/${id}`);
export const apiAdminGuideStarters = () => client.post<never, { success: boolean; data: { added: number } }>(`${A}/starters`);
// The AI draft takes a while (about a minute); give it room.
export const apiAdminGuideAiDraft = (id: string) => client.post<never, { success: boolean; data: AdminGuide }>(`${A}/${id}/ai-draft`, {}, { timeout: 180_000 });
export const apiAdminGuidePublish = (id: string) => client.post<never, { success: boolean; data: AdminGuide }>(`${A}/${id}/publish`);
export const apiAdminGuideUnpublish = (id: string) => client.post<never, { success: boolean; data: AdminGuide }>(`${A}/${id}/unpublish`);
