import client from '../client';
import { ENDPOINTS } from '../endpoints';
import type { SheetContent } from './aiFeatures';

interface Ok<T> { success: boolean; data: T }

export type PracticeQuestionType = 'mcq' | 'short' | 'match' | 'order';

/** Seller-side question (full, with answers). `_id` exists once saved. */
export interface PracticeQuestion {
  _id?: string;
  type: PracticeQuestionType;
  prompt: string;
  explanation?: string;
  choices?: string[];
  answerIndex?: number;
  acceptedAnswers?: string[];
  /** match: pairs (stored order = correct pairing). */
  pairs?: { left: string; right: string }[];
  /** order: items in the CORRECT order. */
  items?: string[];
}
export interface PracticeSetInput { questions: PracticeQuestion[]; previewCount: number }

export const PRACTICE_MAX_QUESTIONS = 30;
export const PRACTICE_MAX_PREVIEW = 5;

/** Public product views only carry the count. */
export interface PracticeSummary { count: number; previewCount: number }

export interface PublicPracticeQuestion {
  id: string; type: PracticeQuestionType; prompt: string; choices?: string[];
  /** match: the left sides in order and the right sides shuffled. */
  lefts?: string[]; rights?: string[];
  /** order: the items, shuffled. */
  items?: string[];
}
export interface PracticeData {
  productId: string;
  name: string;
  access: 'full' | 'preview' | 'none';
  total: number;
  previewCount: number;
  questions: PublicPracticeQuestion[];
  bestPercent: number | null;
  attempts: number;
}
export interface PracticeResultRow {
  id: string; correct: boolean; correctAnswer: string; explanation?: string | null;
  correctPairs?: { left: string; right: string }[];
  correctOrder?: string[];
}
export interface PracticeSubmitResult {
  correct: number;
  total: number;
  percent: number;
  results: PracticeResultRow[];
  access: 'full' | 'preview' | 'none';
  saved: boolean;
}
/** mcq = choice index, short = text, match = the right side picked for each left (same order), order = the items in the learner's order. */
export type PracticeAnswers = Record<string, number | string | string[]>;

export const apiGetPractice = (idOrSlug: string) =>
  client.get<never, Ok<PracticeData>>(ENDPOINTS.PRACTICE.BY_PRODUCT(idOrSlug));

export const apiSubmitPractice = (idOrSlug: string, answers: PracticeAnswers) =>
  client.post<never, Ok<PracticeSubmitResult>>(ENDPOINTS.PRACTICE.SUBMIT(idOrSlug), { answers });

/** Pure converter of the AI quiz shape to practice questions (nothing is saved). */
export const apiPracticeFromQuiz = (quiz: SheetContent) =>
  client.post<never, Ok<{ questions: PracticeQuestion[] }>>(ENDPOINTS.PRACTICE.FROM_QUIZ, { quiz });
