// Pure config for the social post builder (no imports, so scripts/test-social-post.mjs can load it in Node).

export type LangKey = 'en' | 'ur' | 'roman_ur' | 'pa' | 'ps' | 'sd' | 'bal';
export type FontKey = 'latin' | 'nastaliq' | 'naskh';

/** Urdu, Punjabi (Shahmukhi) and Balochi in Nastaliq; Pashto and Sindhi in Naskh (how they are normally printed). */
export const LANGS: { key: LangKey; label: string; native: string; rtl: boolean; font: FontKey; nativeReview: boolean }[] = [
  { key: 'en', label: 'English', native: 'English', rtl: false, font: 'latin', nativeReview: false },
  { key: 'ur', label: 'Urdu', native: 'اردو', rtl: true, font: 'nastaliq', nativeReview: false },
  { key: 'roman_ur', label: 'Roman Urdu', native: 'Roman Urdu', rtl: false, font: 'latin', nativeReview: false },
  { key: 'pa', label: 'Punjabi', native: 'پنجابی', rtl: true, font: 'nastaliq', nativeReview: true },
  { key: 'ps', label: 'Pashto', native: 'پښتو', rtl: true, font: 'naskh', nativeReview: true },
  { key: 'sd', label: 'Sindhi', native: 'سنڌي', rtl: true, font: 'naskh', nativeReview: true },
  { key: 'bal', label: 'Balochi', native: 'بلوچی', rtl: true, font: 'nastaliq', nativeReview: true },
];
export const langMeta = (k: string) => LANGS.find((l) => l.key === k) ?? LANGS[0];

export const GOALS: { key: string; label: string }[] = [
  { key: 'new_arrival', label: 'New arrival' },
  { key: 'sale', label: 'Sale / discount' },
  { key: 'bestseller', label: 'Bestseller' },
  { key: 'back_to_school', label: 'Back to school' },
  { key: 'occasion', label: 'Occasion' },
  { key: 'testimonial', label: 'Customer love' },
  { key: 'educational_tip', label: 'Learning tip' },
  { key: 'giveaway', label: 'Giveaway' },
  { key: 'brand', label: 'About us' },
];

export const TONES: { key: string; label: string }[] = [
  { key: 'friendly', label: 'Friendly' },
  { key: 'premium', label: 'Premium' },
  { key: 'urgent', label: 'Energetic' },
  { key: 'islamic', label: 'Islamic values' },
  { key: 'playful', label: 'Playful (kids)' },
];

export const FORMATS: { key: 'ig_square' | 'ig_portrait' | 'story' | 'fb_feed' | 'fb_square'; label: string; platform: 'instagram' | 'facebook'; w: number; h: number }[] = [
  { key: 'ig_square', label: 'Instagram square', platform: 'instagram', w: 1080, h: 1080 },
  { key: 'ig_portrait', label: 'Instagram portrait', platform: 'instagram', w: 1080, h: 1350 },
  { key: 'story', label: 'Story / Reel cover', platform: 'instagram', w: 1080, h: 1920 },
  { key: 'fb_feed', label: 'Facebook feed', platform: 'facebook', w: 1200, h: 630 },
  { key: 'fb_square', label: 'Facebook square', platform: 'facebook', w: 1080, h: 1080 },
];
export const formatMeta = (k: string) => FORMATS.find((f) => f.key === k) ?? FORMATS[0];

export const TEMPLATES: { key: 'premium' | 'tinted' | 'sale' | 'islamic' | 'collage' | 'quote' | 'minimal'; label: string; hint: string }[] = [
  { key: 'premium', label: 'Premium', hint: 'Deep colour, serif headline, gold accents' },
  { key: 'tinted', label: 'Light card', hint: 'Soft tinted background, friendly' },
  { key: 'sale', label: 'Sale badge', hint: 'Big discount, old price struck through' },
  { key: 'islamic', label: 'Islamic', hint: 'Geometric pattern, emerald and gold' },
  { key: 'collage', label: 'Collage', hint: 'Up to 4 products together' },
  { key: 'quote', label: 'Quote', hint: 'Rating or a short quote, elegant' },
  { key: 'minimal', label: 'Minimal', hint: 'Product on white, clean' },
];

/** Instagram allows 2,200 characters and 30 hashtags; Facebook posts work best with a few hashtags. */
export const IG_CAPTION_MAX = 2200;
export const IG_HASHTAG_MAX = 30;
export const FB_HASHTAG_COUNT = 5;
