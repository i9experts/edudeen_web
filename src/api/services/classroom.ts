import client from '../client';
import type { MarketplaceProduct } from './marketplace';

type Ok<T> = { success: boolean; message?: string; data: T };

// ── Product Q&A ──────────────────────────────────────────────────────────────

export interface ProductQuestion {
  _id: string;
  question: string;
  answer: string | null;
  answeredAt: string | null;
  askerName: string;
  createdAt: string;
  isMine: boolean;
}

export interface SellerQuestion {
  _id: string;
  /** Set when the learner asked from inside the course player. */
  lessonTitle?: string | null;
  productId: string;
  productName: string;
  productSlug: string | null;
  productImage: string | null;
  askerName: string;
  question: string;
  answer: string | null;
  answeredAt: string | null;
  hidden: boolean;
  createdAt: string;
}

export const apiGetProductQuestions = (idOrSlug: string) => client.get<never, Ok<ProductQuestion[]>>(`/api/product-questions/product/${idOrSlug}`);
export const apiAskQuestion = (idOrSlug: string, question: string) =>
  client.post<never, Ok<{ _id: string }>>(`/api/product-questions/product/${idOrSlug}`, { question });
export const apiDeleteQuestion = (id: string) => client.delete<never, Ok<unknown>>(`/api/product-questions/${id}`);
export const apiGetSellerQuestions = (storeId: string, status?: string) =>
  client.get<never, Ok<{ unanswered: number; questions: SellerQuestion[] }>>(`/api/product-questions/seller/${storeId}${status ? `?status=${status}` : ''}`);
export const apiAnswerQuestion = (storeId: string, id: string, answer: string) =>
  client.patch<never, Ok<SellerQuestion>>(`/api/product-questions/seller/${storeId}/${id}/answer`, { answer });
export const apiSetQuestionHidden = (storeId: string, id: string, hidden: boolean) =>
  client.patch<never, Ok<unknown>>(`/api/product-questions/seller/${storeId}/${id}/visibility`, { hidden });

// ── Bundles ──────────────────────────────────────────────────────────────────

export interface PublicBundle {
  _id: string;
  name: string;
  nameUr?: string | null;
  coverImage?: string | null;
  slug: string;
  description: string;
  discountPercent: number;
  storeId: string;
  storeName: string | null;
  storeSlug: string | null;
  currency: string;
  totalPrice: number;
  bundlePrice: number;
  savings: number;
  products: MarketplaceProduct[];
}

export interface SellerBundle {
  _id: string;
  name: string;
  slug: string;
  description: string;
  discountPercent: number;
  productIds: string[];
  isActive: boolean;
  nameUr?: string | null;
  coverImage?: string | null;
  products: { _id: string; name: string; image: string | null; status: string; isDelete?: boolean }[];
  /** Read-time values from the API (same arithmetic as the cart). */
  validCount?: number;
  displayStatus?: 'active' | 'incomplete' | 'draft';
  currency?: string | null;
  totalPrice?: number;
  bundlePrice?: number;
  savings?: number;
}

export interface BundleQuote { currency: string | null; itemCount: number; totalPrice: number; bundlePrice: number; savings: number }
export interface BundleSuggestion { _id: string; name: string; image: string | null; reason: string }

export interface BundleInput {
  nameUr?: string | null;
  coverImage?: string | null;
  name: string;
  description?: string;
  productIds: string[];
  discountPercent: number;
  isActive?: boolean;
}

export const apiGetBundlesForProduct = (productId: string) => client.get<never, Ok<PublicBundle[]>>(`/api/bundles/for-product/${productId}`);
export const apiGetBundle = (slug: string) => client.get<never, Ok<PublicBundle>>(`/api/bundles/public/${encodeURIComponent(slug)}`);
export const apiGetSellerBundles = (storeId: string) => client.get<never, Ok<SellerBundle[]>>(`/api/bundles/seller/${storeId}`);
export const apiCreateBundle = (storeId: string, body: BundleInput) => client.post<never, Ok<SellerBundle>>(`/api/bundles/seller/${storeId}`, body);
export const apiUpdateBundle = (storeId: string, id: string, body: Partial<BundleInput>) => client.patch<never, Ok<SellerBundle>>(`/api/bundles/seller/${storeId}/${id}`, body);
export const apiDeleteBundle = (storeId: string, id: string) => client.delete<never, Ok<unknown>>(`/api/bundles/seller/${storeId}/${id}`);
export const apiDuplicateBundle = (storeId: string, id: string) => client.post<never, Ok<SellerBundle>>(`/api/bundles/seller/${storeId}/${id}/duplicate`, {});
export const apiQuoteBundle = (storeId: string, productIds: string[], discountPercent: number, signal?: AbortSignal) =>
  client.post<never, Ok<BundleQuote>>(`/api/bundles/seller/${storeId}/quote`, { productIds, discountPercent }, { signal });
export const apiBundleSuggestions = (storeId: string, productIds: string[], signal?: AbortSignal) =>
  client.post<never, Ok<BundleSuggestion[]>>(`/api/bundles/seller/${storeId}/suggestions`, { productIds }, { signal });
/** A store's live bundles for its public page. */
export const apiGetStoreBundles = (storeId: string) => client.get<never, Ok<PublicBundle[]>>(`/api/bundles/store/${storeId}`);

// ── Curated shelves (Edudeen picks) ──────────────────────────────────────────

export interface CuratedShelf {
  _id: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  image: string | null;
  products: MarketplaceProduct[];
}

export interface CuratedCollectionAdmin {
  _id: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  image: string | null;
  productIds: string[];
  rule: { educationLevel: string | null; curriculum: string | null; categoryId: string | null; tags: string[] };
  status: 'active' | 'draft';
  showOnHome: boolean;
  order: number;
  startsAt: string | null;
  endsAt: string | null;
  products?: { _id: string; name: string; slug: string; images?: string[]; status: string }[];
}

export const apiGetHomeShelves = () => client.get<never, Ok<CuratedShelf[]>>('/api/curated-collections/home');
/** One "Shop by collection" row: an Edudeen Pick or a main category, with its first products. */
export interface CollectionOverviewRow {
  type: 'pick' | 'category';
  key: string;
  title: string;
  subtitle: string;
  slug: string;
  total: number;
  products: MarketplaceProduct[];
}
export const apiGetCollectionsOverview = (perRow = 10) =>
  client.get<never, Ok<CollectionOverviewRow[]>>('/api/curated-collections/overview', { params: { perRow } });
export const apiGetShelf = (slug: string) => client.get<never, Ok<CuratedShelf>>(`/api/curated-collections/${encodeURIComponent(slug)}`);
export const apiAdminListShelves = () => client.get<never, Ok<CuratedCollectionAdmin[]>>('/api/admin/curated-collections');
export const apiAdminGetShelf = (id: string) => client.get<never, Ok<CuratedCollectionAdmin>>(`/api/admin/curated-collections/${id}`);
export const apiAdminCreateShelf = (body: Partial<CuratedCollectionAdmin>) => client.post<never, Ok<CuratedCollectionAdmin>>('/api/admin/curated-collections', body);
export const apiAdminUpdateShelf = (id: string, body: Partial<CuratedCollectionAdmin>) => client.patch<never, Ok<CuratedCollectionAdmin>>(`/api/admin/curated-collections/${id}`, body);
export const apiAdminDeleteShelf = (id: string) => client.delete<never, Ok<unknown>>(`/api/admin/curated-collections/${id}`);
export const apiAdminSearchProducts = (q: string) =>
  client.get<never, Ok<{ _id: string; name: string; slug: string; image: string | null }[]>>(`/api/admin/curated-collections/product-search?q=${encodeURIComponent(q)}`);

// ── Courses ───────────────────────────────────────────────────

export type LessonType = 'video' | 'audio' | 'pdf' | 'text' | 'quiz';
export interface CourseFileRef {
  url: string; name: string; size?: number | null; mimeType?: string | null;
  /** Builder only: a link the seller's browser can play (a signed link from the API, or a local blob right after upload). Never saved. */
  playUrl?: string | null;
}
/** Urdu / English subtitles of a video or voice lesson. `content` is WebVTT (timed) or a plain transcript. */
export interface LessonSubtitle { lang: 'ur' | 'en' | 'roman_ur'; kind?: 'timed' | 'text'; content: string }
export interface QuizQuestionInput { question: string; options: string[]; answerIndex: number }
export interface CourseLessonInput {
  _id?: string;
  title: string;
  type: LessonType;
  file: CourseFileRef | null;
  /** External video (YouTube / Vimeo https link) used instead of an uploaded file. */
  videoUrl?: string | null;
  subtitles?: LessonSubtitle[];
  /** Files learners can download next to the lesson (max 5). */
  resources?: CourseFileRef[];
  text: string;
  durationMinutes: number | null;
  isPreview: boolean;
  quiz: { passPercent: number; questions: QuizQuestionInput[] } | null;
}
export interface CourseSectionInput { _id?: string; title: string; lessons: CourseLessonInput[] }
export interface CourseInstructor { name: string; bio: string }

/** Seller's design for the completion certificate. Every field is optional (older courses have none). */
export interface CertificateConfig {
  watermarkText?: string | null;
  watermarkImageUrl?: string | null;
  stampImageUrl?: string | null;
  signatureName?: string | null;
  signatureTitle?: string | null;
  signatureImageUrl?: string | null;
  /** Header logo override; empty = the store's logo, then Edudeen's. */
  logoImageUrl?: string | null;
  issuerName?: string | null;
}

/** What the buyer prints on their certificate. */
export interface CertificateDetails { fullName: string; guardianName?: string | null; gender?: 'male' | 'female' | null; institute?: string | null; city?: string | null; country?: string | null }

export interface CourseBuilderData {
  product: { _id: string; name: string; slug: string; status: string; deliveryFormat: string; imageCount?: number; classFrom?: string | null; classTo?: string | null };
  sections: CourseSectionInput[];
  certificateEnabled: boolean;
  certificateConfig?: CertificateConfig | null;
  outcomes?: string[];
  instructor?: CourseInstructor | null;
  /** null = lifetime access */
  accessDays?: number | null;
  learners: number;
}

export interface CourseOutline {
  sections: { _id: string; title: string; lessons: { _id: string; title: string; type: LessonType; durationMinutes: number | null; isPreview: boolean }[] }[];
  lessons: number;
  minutes: number;
  certificateEnabled: boolean;
  lessonCount?: number;
  totalMinutes?: number;
  outcomes?: string[];
  instructor?: CourseInstructor | null;
  accessDays?: number | null;
}

export interface LearnView {
  product: { _id: string; name: string; slug: string; image: string | null; storeName: string | null; storeSlug: string | null };
  /** True when the viewer is the course's own teacher (no "Ask the teacher" box for them). Older API: missing. */
  isTeacher?: boolean;
  sections: { _id: string; title: string; lessons: { _id: string; title: string; type: LessonType; durationMinutes: number | null }[] }[];
  certificateEnabled: boolean;
  certificateDetails?: CertificateDetails | null;
  certificateDetailsRequired?: boolean;
  progress: { completedLessonIds: string[]; quizScores: Record<string, number>; lastLessonId: string | null; completedAt: string | null; certificateCode: string | null };
}

export interface LessonContent {
  _id: string;
  title: string;
  type: LessonType;
  text: string;
  durationMinutes: number | null;
  file?: { name: string; mimeType: string; url: string };
  /** External video link (YouTube / Vimeo). */
  videoUrl?: string | null;
  subtitles?: LessonSubtitle[];
  /** Attached downloads (signed, short-lived links). Only sent to enrolled learners. */
  resources?: { name: string; size: number | null; mimeType: string; url: string }[];
  kind?: 'external' | 'file';
  url?: string;
  quiz?: { passPercent: number; questions: { question: string; options: string[] }[] };
}

export interface QuizResult {
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
  passPercent: number;
  answers: number[];
  progress: { completedLessonIds: string[]; completedAt: string | null; certificateCode: string | null } | null;
}

export interface CertificateData {
  code: string;
  learnerName: string;
  courseName: string;
  courseSlug: string | null;
  teacher: string | null;
  storeSlug: string | null;
  completedAt: string;
  /** Added with the certificate designer; older certificates lack these. */
  courseTitle?: string;
  instructorName?: string | null;
  storeName?: string | null;
  storeLogoUrl?: string | null;
  issuedAt?: string;
  guardianName?: string | null;
  gender?: 'male' | 'female' | null;
  institute?: string | null;
  city?: string | null;
  country?: string | null;
  config?: CertificateConfig | null;
}

export interface MyCourse {
  productId: string;
  name: string;
  slug: string;
  image: string | null;
  deliveryFormat: 'course';
  lessons: number;
  completed: number;
  completedAt: string | null;
  certificateCode: string | null;
  accessExpiresAt?: string | null;
  percent?: number;
  lastLessonId?: string | null;
  /** False for draft / deleted / test courses (older API builds omit it). */
  isPublished?: boolean;
}

/** The seller's saved voice recording as bytes (for the in-browser voice editor). */
export const apiGetLessonVoice = (storeId: string, productId: string, lessonId: string) =>
  client.get<never, ArrayBuffer>(`/api/courses/seller/${storeId}/${productId}/lessons/${lessonId}/voice`, { responseType: 'arraybuffer' });
export const apiGetCourseBuilder = (storeId: string, productId: string) => client.get<never, Ok<CourseBuilderData>>(`/api/courses/seller/${storeId}/${productId}`);
export const apiSaveCourse = (storeId: string, productId: string, body: { sections: CourseSectionInput[]; certificateEnabled: boolean; certificateConfig?: CertificateConfig | null; outcomes?: string[]; instructor?: CourseInstructor | null; accessDays?: number | null }) =>
  client.put<never, Ok<{ sections: CourseSectionInput[]; certificateEnabled: boolean }>>(`/api/courses/seller/${storeId}/${productId}`, body);
export const apiGetCourseOutline = (idOrSlug: string) => client.get<never, Ok<CourseOutline>>(`/api/courses/outline/${idOrSlug}`);
export const apiGetPreviewLesson = (idOrSlug: string, lessonId: string) => client.get<never, Ok<LessonContent>>(`/api/courses/preview/${idOrSlug}/${lessonId}`);
export const apiSaveCertificateDetails = (idOrSlug: string, body: CertificateDetails) =>
  client.post<never, Ok<{ certificateDetails: CertificateDetails | null }>>(`/api/courses/learn/${idOrSlug}/certificate-details`, body);
export const apiGetLearnView = (idOrSlug: string) => client.get<never, Ok<LearnView>>(`/api/courses/learn/${idOrSlug}`);
export const apiGetLesson = (idOrSlug: string, lessonId: string) => client.get<never, Ok<LessonContent>>(`/api/courses/learn/${idOrSlug}/lessons/${lessonId}`);
export const apiCompleteLesson = (idOrSlug: string, lessonId: string) =>
  client.post<never, Ok<{ completedLessonIds: string[]; completedAt: string | null; certificateCode: string | null }>>(`/api/courses/learn/${idOrSlug}/lessons/${lessonId}/complete`, {});
/** Audio/video: tell the server how many seconds were really played since the last report. `enough` = server counts >= 90%. */
export const apiReportPlayed = (idOrSlug: string, lessonId: string, seconds: number, durationSeconds: number | null) =>
  client.post<never, Ok<{ seconds: number; enough: boolean }>>(`/api/courses/learn/${idOrSlug}/lessons/${lessonId}/played`, { seconds, ...(durationSeconds ? { durationSeconds } : {}) });
/** "Ask the teacher" inside the player: questions about one lesson. */
export interface LessonQuestion { _id: string; question: string; answer: string | null; answeredAt: string | null; askerName: string; createdAt: string; isMine: boolean }
export const apiGetLessonQuestions = (idOrSlug: string, lessonId: string) =>
  client.get<never, Ok<LessonQuestion[]>>(`/api/courses/learn/${idOrSlug}/lessons/${lessonId}/questions`);
export const apiAskTeacher = (idOrSlug: string, lessonId: string, question: string) =>
  client.post<never, { success: boolean; message?: string }>(`/api/courses/learn/${idOrSlug}/lessons/${lessonId}/questions`, { question });
/** Teacher announcements to everyone enrolled in a course. */
export interface CourseAnnouncement { _id: string; message: string; createdAt: string; notified?: number }
export const apiGetLearnerAnnouncements = (idOrSlug: string) => client.get<never, Ok<CourseAnnouncement[]>>(`/api/courses/learn/${idOrSlug}/announcements`);
export const apiGetSellerAnnouncements = (storeId: string, productId: string) => client.get<never, Ok<CourseAnnouncement[]>>(`/api/courses/seller/${storeId}/${productId}/announcements`);
export const apiPostAnnouncement = (storeId: string, productId: string, message: string) =>
  client.post<never, { success: boolean; message?: string }>(`/api/courses/seller/${storeId}/${productId}/announcements`, { message });
export const apiDeleteAnnouncement = (storeId: string, productId: string, id: string) => client.delete<never, { success: boolean }>(`/api/courses/seller/${storeId}/${productId}/announcements/${id}`);

/** A learner's private note on a lesson; `atSeconds` pins it to a moment of a video / voice lesson. */
export interface LessonNote { _id: string; text: string; atSeconds: number | null; createdAt: string }
export const apiGetLessonNotes = (idOrSlug: string, lessonId: string) => client.get<never, Ok<LessonNote[]>>(`/api/courses/learn/${idOrSlug}/lessons/${lessonId}/notes`);
export const apiAddLessonNote = (idOrSlug: string, lessonId: string, text: string, atSeconds: number | null) =>
  client.post<never, Ok<LessonNote>>(`/api/courses/learn/${idOrSlug}/lessons/${lessonId}/notes`, { text, atSeconds });
export const apiDeleteLessonNote = (idOrSlug: string, noteId: string) => client.delete<never, { success: boolean }>(`/api/courses/learn/${idOrSlug}/notes/${noteId}`);
/** Every note the learner wrote in a course, in lesson order (for the "Download my notes" file). */
export interface CourseNoteExportRow { _id: string; lessonId: string; lessonTitle: string; text: string; atSeconds: number | null; createdAt: string }
export const apiGetAllCourseNotes = (idOrSlug: string) =>
  client.get<never, Ok<{ courseName: string; courseSlug: string; notes: CourseNoteExportRow[] }>>(`/api/courses/learn/${idOrSlug}/notes`);
export const apiSubmitQuiz =(idOrSlug: string, lessonId: string, answers: number[]) =>
  client.post<never, Ok<QuizResult>>(`/api/courses/learn/${idOrSlug}/lessons/${lessonId}/quiz`, { answers });
export const apiVerifyCertificate = (code: string) => client.get<never, Ok<CertificateData>>(`/api/courses/certificates/${encodeURIComponent(code)}`);
export const apiGetMyCourses = () => client.get<never, Ok<MyCourse[]>>('/api/courses/mine');

export interface CourseStudent { userId: string; name: string; email: string; enrolledAt: string | null; completedLessons: number; totalLessons: number; percent: number; lastActiveAt: string | null; completedAt: string | null; certificateCode: string | null }
export interface RosterRow { userId: string; name: string; email: string | null; productId: string; productName: string; kind: 'course' | 'file'; enrolledAt: string; isFree: boolean; percent: number | null; completedLessons: number | null; totalLessons: number | null; downloads: number | null; lastActivityAt: string | null; accessEnded: boolean }
export type RosterSortKey = 'enrolled' | 'progress' | 'activity' | 'name';
export type RosterStatusKey = 'all' | 'not_started' | 'in_progress' | 'completed' | 'inactive14';
export interface RosterStats { totalStudents: number; avgCompletionPct: number | null; active7d: number }
export interface RosterStatusCounts { all: number; notStarted: number; inProgress: number; completed: number; inactive14: number }
export interface RosterPage { total: number; page: number; limit: number; totalPages: number; rows: RosterRow[]; products: { id: string; name: string; count: number }[]; stats: RosterStats; statusCounts: RosterStatusCounts }
export interface RosterFilters { productId?: string; q?: string; sort?: RosterSortKey; order?: 'asc' | 'desc'; status?: RosterStatusKey }
const rosterParams = (f: RosterFilters) => ({
  ...(f.productId ? { productId: f.productId } : {}), ...(f.q ? { q: f.q } : {}),
  ...(f.sort ? { sort: f.sort } : {}), ...(f.order ? { order: f.order } : {}), ...(f.status && f.status !== 'all' ? { status: f.status } : {}),
});

export interface RosterStudentItem {
  productId: string; productName: string; kind: 'course' | 'file'; enrolledAt: string; isFree: boolean;
  orders: { orderNumber: string; free: boolean }[];
  downloads: number | null; percent: number | null; completedLessons?: number; totalLessons?: number;
  sections: { title: string; lessons: { title: string; done: boolean }[] }[];
  lastActivityAt: string | null; accessEnded: boolean;
}
export interface RosterStudentDetail { userId: string; name: string; email: string | null; enrolledAt: string; lastActivityAt: string | null; items: RosterStudentItem[] }
/** One student of this store (masked e-mail, lesson checklist / download count, order numbers). */
export const apiGetRosterStudent = (storeId: string, userId: string) =>
  client.get<never, Ok<RosterStudentDetail>>(`/api/courses/seller/${storeId}/roster/student/${userId}`);
/** Finds or opens the single thread with a student (sends nothing). */
export const apiSellerStartConversation = (storeId: string, buyerId: string) =>
  client.post<never, { conversationId: string }>('/api/messaging/seller/start', { storeId, buyerId });
/** Store-level students & downloads (courses + files, paid and free claims). */
export const apiGetStoreRoster = (storeId: string, f: RosterFilters, page = 1, limit = 25) =>
  client.get<never, Ok<RosterPage>>(`/api/courses/seller/${storeId}/roster`, { params: { ...rosterParams(f), page, limit } });
/** CSV text of the current filter (newest 5000 rows). */
export const apiExportStoreRoster = (storeId: string, f: RosterFilters) =>
  client.get<never, string>(`/api/courses/seller/${storeId}/roster/export`, { params: rosterParams(f), responseType: 'text' });

export const apiGetCourseStudents = (storeId: string, productId: string, page = 1, limit = 20) =>
  client.get<never, Ok<{ total: number; students: CourseStudent[] }>>(`/api/courses/seller/${storeId}/${productId}/students?page=${page}&limit=${limit}`);

/** Active bundles for the home shelf (live products only). */
export const apiGetPublicBundles = (limit = 6) => client.get<never, Ok<PublicBundle[]>>(`/api/bundles/public?limit=${limit}`);
