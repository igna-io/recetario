import type { SupabaseClient } from '@supabase/supabase-js';

export type RecipeLocale = 'en' | 'es' | 'pt-BR';
export interface Source {
  id: string;
  name: string;
  url?: string;
  contribution?: string;
  text?: string;
}
export interface RecipeContent { title: string; description: string; background: string; body: string; tags: string[]; sources: Source[] }
export interface RecipeProvenance {
  createdAt: string; createdById: string; createdByName: string;
  updatedAt: string; updatedById: string; updatedByName: string;
}
export interface RecipeVersion extends RecipeContent {
  id: string; version: number; createdAt: string; authorId: string; authorName: string;
  originalLanguage: RecipeLocale | null;
}
export interface RecipeVariation { id: string; name: string; currentVersion: number; translatedName?: string | null }
export interface RecipeFamily { id: string; defaultRecipeId: string; variations: RecipeVariation[] }
export interface TranslationHead { locale: RecipeLocale; recipeVersion: number; translationRevision: number }
export interface RecipeTranslation extends TranslationHead {
  recipeId: string; title: string; description: string; background: string; body: string;
  createdAt: string; authorId: string; authorName: string;
  variationName: string | null;
}
export type TranslationStatus = 'original' | 'available' | 'missing' | 'stale';
export interface RecipeSummary {
  id: string; title: string; description: string; tags: string[]; version: number; updatedAt: string;
  sourceNames: string[]; noteCount: number; provenance: RecipeProvenance;
  family?: RecipeFamily | null; variationName?: string | null;
  translationStatus?: TranslationStatus;
  translation?: (TranslationHead & Pick<RecipeTranslation, 'title' | 'description'> & { variationName?: string | null }) | null;
  matchingVariations?: RecipeVariation[];
}
export interface CookingNote {
  id: string; recipeId: string; body: string; cookedOn: string | null;
  recipeVersion: number | null; sources: Source[]; createdAt: string;
  authorId: string; authorName: string;
}
export interface RecipeDetail {
  recipe: RecipeVersion; currentVersion: number; provenance: RecipeProvenance; notes: CookingNote[]; nextNotesCursor: number | null;
  family: RecipeFamily | null; variationName: string | null; derivedFrom: { recipeId: string; version: number } | null;
  translation: RecipeTranslation | null; translationStatus: TranslationStatus; availableTranslations: TranslationHead[];
}
export interface SearchInput { query?: string; tag?: string; cursor?: number; locale?: RecipeLocale; groupByDish?: boolean }
export interface GetRecipeInput { recipeId: string; version?: number; notesCursor?: number; sourceIds?: string[]; locale?: RecipeLocale; translationRevision?: number }
export interface GetCookingNoteInput { recipeId: string; noteId: string }
export interface RecipeWriteContent extends Omit<RecipeContent, 'description' | 'background'> {
  description?: string; background?: string; originalLanguage?: RecipeLocale; variationName?: string;
}
export interface AdditionalRecipeUpdate extends RecipeWriteContent { recipeId: string; expectedVersion: number }
export interface SaveRecipeInput extends RecipeWriteContent {
  recipeId?: string; expectedVersion?: number; idempotencyKey: string;
  variationOf?: { recipeId: string; version: number };
  confirmedScope?: { recipeIds: string[] }; additionalUpdates?: AdditionalRecipeUpdate[];
}
export interface SaveRecipeTranslationInput {
  recipeId: string; recipeVersion: number; locale: RecipeLocale; expectedTranslationRevision: number;
  title: string; description: string; background: string; body: string; idempotencyKey: string;
  variationName?: string;
}
export interface AddNoteInput {
  recipeId: string; body: string; cookedOn?: string; recipeVersion?: number;
  sourceIds?: string[]; idempotencyKey: string;
}
export interface HistoryInput { recipeId: string; cursor?: number; translationFor?: { version: number; locale: RecipeLocale } }
export interface RecipeHistory { versions: RecipeHistoryItem[]; translations?: RecipeTranslation[]; nextCursor: number | null }
export interface ActorContext {
  supabase: SupabaseClient; userId: string; householdId: string; name: string; clientId?: string;
}
export interface RecipeHistoryItem { version: number; title: string; authorName: string; createdAt: string; sourceNames: string[] }
