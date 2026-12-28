/** Optional "Resource type" (what it is) and "File type" (what the buyer downloads) filters. Values mirror the API. */
export const RESOURCE_TYPES = [
  { value: 'worksheet',     label: 'Worksheet' },
  { value: 'lesson',        label: 'Lesson' },
  { value: 'assessment',    label: 'Assessment and revision' },
  { value: 'activity_game', label: 'Activity, game or quiz' },
  { value: 'unit_plan',     label: 'Unit of work' },
  { value: 'presentation',  label: 'Presentation' },
  { value: 'book_ebook',    label: 'Book or e-book' },
  { value: 'past_paper',    label: 'Past paper' },
  { value: 'notes',         label: 'Notes' },
  { value: 'flashcards',    label: 'Flashcards' },
  { value: 'printable',     label: 'Printable' },
  { value: 'chart_poster',  label: 'Chart or poster' },
  { value: 'certificate',   label: 'Certificate or award' },
  { value: 'planner',       label: 'Planner or template' },
  { value: 'other',         label: 'Other' },
] as const;

export const FILE_TYPES = [
  { value: 'pdf',        label: 'PDF' },
  { value: 'word',       label: 'Word' },
  { value: 'powerpoint', label: 'PowerPoint' },
  { value: 'excel',      label: 'Excel' },
  { value: 'image',      label: 'Image' },
  { value: 'zip',        label: 'Zip' },
  { value: 'audio',      label: 'Audio' },
  { value: 'video',      label: 'Video' },
  { value: 'other',      label: 'Other' },
] as const;

export const resourceTypeLabel = (v?: string | null) => RESOURCE_TYPES.find(r => r.value === v)?.label ?? null;
export const fileTypeLabel = (v: string) => FILE_TYPES.find(r => r.value === v)?.label ?? v;

/** URL value (comma list) -> only known values. */
export const parseTypeList = (raw: string | null | undefined, list: readonly { value: string }[]): string[] => {
  const ok = new Set(list.map(i => i.value));
  return Array.from(new Set((raw ?? '').split(',').map(s => s.trim()).filter(s => ok.has(s))));
};

/** Optional "Language" filter (Product.language). Values mirror the API. */
export const LANGUAGES = [
  { value: 'ur',    label: 'Urdu' },
  { value: 'en',    label: 'English' },
  { value: 'ar',    label: 'Arabic' },
  { value: 'mixed', label: 'Mixed' },
] as const;
export const languageLabel = (v: string) => LANGUAGES.find(r => r.value === v)?.label ?? v;
