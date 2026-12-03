import type { SupabaseClient } from '@supabase/supabase-js';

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
}
export interface RecipeSummary {
  id: string; title: string; description: string; tags: string[]; version: number; updatedAt: string;
  sourceNames: string[]; noteCount: number; provenance: RecipeProvenance;
}
export interface CookingNote {
  id: string; recipeId: string; body: string; cookedOn: string | null;
  recipeVersion: number | null; sources: Source[]; createdAt: string;
  authorId: string; authorName: string;
}
export interface RecipeDetail {
  recipe: RecipeVersion; currentVersion: number; provenance: RecipeProvenance; notes: CookingNote[]; nextNotesCursor: number | null;
}
export interface SearchInput { query?: string; tag?: string; cursor?: number }
export interface GetRecipeInput { recipeId: string; version?: number; notesCursor?: number; sourceIds?: string[] }
export interface GetCookingNoteInput { recipeId: string; noteId: string }
export interface SaveRecipeInput extends Omit<RecipeContent, 'description' | 'background'> {
  description?: string; background?: string;
  recipeId?: string; expectedVersion?: number; idempotencyKey: string;
}
export interface AddNoteInput {
  recipeId: string; body: string; cookedOn?: string; recipeVersion?: number;
  sourceIds?: string[]; idempotencyKey: string;
}
export interface HistoryInput { recipeId: string; cursor?: number }
export interface ActorContext {
  supabase: SupabaseClient; userId: string; householdId: string; name: string; clientId?: string;
}
export interface RecipeHistoryItem { version: number; title: string; authorName: string; createdAt: string; sourceNames: string[] }
