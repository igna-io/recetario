'use client';
import Link from 'next/link';
import { Search, Sprout, X } from 'lucide-react';
import type { RecipeSummary } from '@/lib/contracts';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { RecipeEditor } from './recipe-editor';
import { formatDate } from './api';
import { bookHref } from '@/lib/book-query';
import { useLocale } from './locale-provider';

export function Book({ recipes, nextCursor, query = '', tag = '', demo = false }: { recipes: RecipeSummary[]; nextCursor: number | null; query?: string; tag?: string; demo?: boolean }) {
  const { t, locale } = useLocale();
  const filtered = Boolean(query || tag);
  return <main id="main" className="page-shell">
    <div className="page-heading"><div><p className="eyebrow">{t('Collected, cooked, made our own')}</p><h1 className="page-title">{t('Our recipe book.')}</h1><p className="page-description">{t('Good things to make. A place to remember how.')}</p></div><RecipeEditor disabled={demo} /></div>
    <form action={demo ? '/demo' : '/'} method="get" className="search-bar" role="search">
      {tag && <input type="hidden" name="tag" value={tag} />}
      <div className="search-field"><Search size={16} aria-hidden="true" /><label htmlFor="recipe-search" className="sr-only">{t('Search recipes, sources, and notes')}</label><Input key={`${query}:${tag}`} id="recipe-search" name="query" defaultValue={query} maxLength={200} placeholder={t('Find a recipe, ingredient, or note…')} /></div><Button type="submit" variant="outline">{t('Search')}</Button>
    </form>
    {filtered && <div className="active-filters">
      {tag && <Link href={bookHref({ query }, demo)} className="filter-chip" aria-label={t('Remove {tag} tag filter', { tag })}>{tag}<X size={13} aria-hidden="true" /></Link>}
      <Link href={bookHref({}, demo)} className="quiet-link underline">{t('Clear all')}</Link>
    </div>}
    <div className="list-label"><span>{query ? t('Results for “{query}”', { query }) : tag ? t('Tagged “{tag}”', { tag }) : t('The collection')}</span><span>{recipes.length}{nextCursor !== null ? '+' : ''} {recipes.length === 1 ? t('recipe') : t('recipes')}</span></div>
    {recipes.length ? <div>{recipes.map(recipe => <article key={recipe.id} className="recipe-row">
      <div>
        <h2 className="recipe-row-title"><Link className="recipe-row-link" href={demo ? `/demo?recipe=${recipe.id}` : `/recipes/${recipe.id}`}>{recipe.translationStatus === 'available' ? recipe.translation?.title || recipe.title : recipe.title}</Link></h2>
        {(recipe.translation?.description ?? recipe.description) && <p className="recipe-row-description">{recipe.translationStatus === 'available' ? recipe.translation?.description ?? recipe.description : recipe.description}</p>}
        {recipe.translationStatus === 'stale' && <p className="field-hint">{t('Translation needs an update · Showing original')}</p>}
        {recipe.translationStatus === 'missing' && <p className="field-hint">{t('Showing original')}</p>}
        {recipe.family && recipe.family.variations.length > 1 && <div className="index-variations"><span>{t('{count} variations', { count: recipe.family.variations.length })}</span>{(recipe.matchingVariations?.length ? recipe.matchingVariations : recipe.family.variations).map(variation => <Link key={variation.id} href={demo ? `/demo?recipe=${variation.id}` : `/recipes/${variation.id}`}>{variation.translatedName || (variation.name === 'Original' ? t('Original') : variation.name)}</Link>)}</div>}
        {recipe.tags.length > 0 && <div className="recipe-row-detail"><div className="tag-list">{recipe.tags.map(recipeTag => <Link className="tag" key={recipeTag} aria-current={tag === recipeTag ? 'true' : undefined} href={bookHref({ query, tag: tag === recipeTag ? undefined : recipeTag }, demo)}>{recipeTag}</Link>)}</div></div>}
      </div>
      <div className="recipe-row-meta">
        <div>{t('Added by {name}', { name: recipe.provenance.createdByName })} · <time dateTime={recipe.provenance.createdAt}>{formatDate(recipe.provenance.createdAt, locale)}</time></div>
        {recipe.version > 1 && <div>{t('Updated by {name}', { name: recipe.provenance.updatedByName })} · <time dateTime={recipe.provenance.updatedAt}>{formatDate(recipe.provenance.updatedAt, locale)}</time></div>}
      </div>
    </article>)}</div> : <section className="empty-state"><Sprout className="empty-flourish" strokeWidth={1} /><h2>{filtered ? t('Nothing here just yet.') : t('Start with something you love.')}</h2><p>{filtered ? t('Try another search or remove a tag filter.') : t('Add a family favorite, or ask your agent to bring in a recipe you want to try.')}</p>{!filtered && <Link href="/connections" className="quiet-link underline">{t('Connect your agent')}</Link>}</section>}
    <footer className="book-footer"><span>{t('Recipes are a starting point.')}<br />{t('The notes make them ours.')}</span>{nextCursor !== null && <Button asChild variant="outline"><Link href={bookHref({ query, tag, cursor: nextCursor }, demo)}>{t('More recipes')}</Link></Button>}</footer>
  </main>;
}
