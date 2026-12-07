export class AppError extends Error {
  constructor(public status: number, message: string, public code = 'invalid_request') { super(message); }
}
export function databaseError(error: { code?: string; message: string } | null): asserts error is null {
  if (!error) return;
  if (error.message.includes('scope_required')) throw new AppError(409, 'Ask which variations this change applies to, then submit their exact recipe IDs as confirmedScope. Read the recipe again to see its variations.', 'scope_required');
  if (error.message.includes('scope_mismatch')) throw new AppError(409, 'The selected variations no longer match this update. Review the exact recipe IDs and their separate changes.', 'scope_mismatch');
  if (error.message.includes('translation_conflict')) throw new AppError(409, 'This translation changed. Read its latest revision before saving.', 'translation_conflict');
  if (error.message.includes('variation_conflict')) throw new AppError(409, 'This variation changed. Reload the recipe family before saving.', 'variation_conflict');
  if (error.message.includes('version_conflict')) throw new AppError(409, 'This recipe changed. Reload the latest version before saving.', 'version_conflict');
  if (error.message.includes('idempotency_conflict')) throw new AppError(409, 'This request key was already used for a different change.', 'idempotency_conflict');
  if (error.code === '42501') throw new AppError(403, 'Your account does not have access to this book.', 'forbidden');
  if (error.message.includes('not_found')) throw new AppError(404, 'Recipe not found.', 'not_found');
  if (error.code === '22023' || error.code === '23514') throw new AppError(400, error.message, 'invalid_request');
  console.error('cookbook.database', error.code);
  throw new AppError(500, 'The book could not be saved or loaded. Please try again.', 'database_error');
}
