import 'server-only';
import type { ActorContext, AddNoteInput, CookingNote, GetCookingNoteInput, GetRecipeInput, HistoryInput, RecipeDetail, RecipeHistory, RecipeSummary, SaveRecipeInput, SaveRecipeTranslationInput, SearchInput, TranslationHead } from '../contracts';
import { addNoteSchema, getCookingNoteSchema, getRecipeSchema, historySchema, saveRecipeSchema, saveRecipeTranslationSchema, searchSchema } from '../schemas';
import { AppError, databaseError } from './errors';

async function call<T>(name: string, input: unknown, actor: ActorContext, extra: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await actor.supabase.rpc(name, { p_household: actor.householdId, p_input: input, ...extra });
  databaseError(error);
  return data as T;
}
export function searchRecipes(input: SearchInput, actor: ActorContext) {
  return call<{ recipes: RecipeSummary[]; nextCursor: number | null }>('cookbook_search', searchSchema.parse(input), actor);
}
export function getRecipe(input: GetRecipeInput, actor: ActorContext, options: { includeAllSourceText?: boolean } = {}) {
  return call<RecipeDetail>('cookbook_get_recipe', getRecipeSchema.parse(input), actor, { p_all_source_text: options.includeAllSourceText === true });
}
export function saveRecipe(input: SaveRecipeInput, actor: ActorContext) {
  return call<{ id: string; version: number; updates?: { id: string; version: number }[] }>('cookbook_save_recipe', saveRecipeSchema.parse(input), actor);
}
export function saveRecipeTranslation(input: SaveRecipeTranslationInput, actor: ActorContext) {
  return call<TranslationHead & { recipeId: string }>('cookbook_save_translation', saveRecipeTranslationSchema.parse(input), actor);
}
export function addCookingNote(input: AddNoteInput, actor: ActorContext) {
  return call<CookingNote>('cookbook_add_note', addNoteSchema.parse(input), actor);
}
export async function getCookingNote(input: GetCookingNoteInput, actor: ActorContext) {
  const { data, error } = await actor.supabase.rpc('cookbook_get_note', { p_household: actor.householdId, p_input: getCookingNoteSchema.parse(input) });
  if (error?.message.includes('note_not_found')) throw new AppError(404, 'Cooking note not found.', 'not_found');
  databaseError(error);
  return data as CookingNote;
}
export function getRecipeHistory(input: HistoryInput, actor: ActorContext) {
  return call<RecipeHistory>('cookbook_history', historySchema.parse(input), actor);
}
export async function exportBook(actor: ActorContext): Promise<Record<string, unknown>> {
  const { data, error } = await actor.supabase.rpc('cookbook_export', { p_household: actor.householdId });
  databaseError(error);
  return data as Record<string, unknown>;
}
