import Link from 'next/link';
import { Search, Sprout, X } from 'lucide-react';
import type { RecipeSummary } from '@/lib/contracts';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { RecipeEditor } from './recipe-editor';
import { formatDate } from './api';
import { bookHref } from '@/lib/book-query';

export function Book({ recipes, nextCursor, query = '', tag = '', demo = false }: { recipes: RecipeSummary[]; nextCursor: number | null; query?: string; tag?: string; demo?: boolean }) {
  const filtered = Boolean(query || tag);
  return <main id="main" className="page-shell">
    <div className="page-heading"><div><p className="eyebrow">Collected, cooked, made our own</p><h1 className="page-title">Our recipe book.</h1><p className="page-description">Good things to make. A place to remember how.</p></div><RecipeEditor disabled={demo} /></div>
    <form action={demo ? '/demo' : '/'} method="get" className="search-bar" role="search">
      {tag && <input type="hidden" name="tag" value={tag} />}
      <div className="search-field"><Search size={16} aria-hidden="true" /><label htmlFor="recipe-search" className="sr-only">Search recipes, sources, and notes</label><Input key={`${query}:${tag}`} id="recipe-search" name="query" defaultValue={query} maxLength={200} placeholder="Find a recipe, ingredient, or note…" /></div><Button type="submit" variant="outline">Search</Button>
    </form>
    {filtered && <div className="active-filters">
      {tag && <Link href={bookHref({ query }, demo)} className="filter-chip" aria-label={`Remove ${tag} tag filter`}>{tag}<X size={13} aria-hidden="true" /></Link>}
      <Link href={bookHref({}, demo)} className="quiet-link underline">Clear all</Link>
    </div>}
    <div className="list-label"><span>{query ? `Results for “${query}”` : tag ? `Tagged “${tag}”` : 'The collection'}</span><span>{recipes.length}{nextCursor !== null ? '+' : ''} {recipes.length === 1 ? 'recipe' : 'recipes'}</span></div>
    {recipes.length ? <div>{recipes.map(recipe => <article key={recipe.id} className="recipe-row">
      <div>
        <h2 className="recipe-row-title"><Link className="recipe-row-link" href={demo ? `/demo?recipe=${recipe.id}` : `/recipes/${recipe.id}`}>{recipe.title}</Link></h2>
        {recipe.description && <p className="recipe-row-description">{recipe.description}</p>}
        {recipe.tags.length > 0 && <div className="recipe-row-detail"><div className="tag-list">{recipe.tags.map(recipeTag => <Link className="tag" key={recipeTag} aria-current={tag === recipeTag ? 'true' : undefined} href={bookHref({ query, tag: tag === recipeTag ? undefined : recipeTag }, demo)}>{recipeTag}</Link>)}</div></div>}
      </div>
      <div className="recipe-row-meta">
        <div>Added by {recipe.provenance.createdByName} · <time dateTime={recipe.provenance.createdAt}>{formatDate(recipe.provenance.createdAt)}</time></div>
        {recipe.version > 1 && <div>Updated by {recipe.provenance.updatedByName} · <time dateTime={recipe.provenance.updatedAt}>{formatDate(recipe.provenance.updatedAt)}</time></div>}
      </div>
    </article>)}</div> : <section className="empty-state"><Sprout className="empty-flourish" strokeWidth={1} /><h2>{filtered ? 'Nothing here just yet.' : 'Start with something you love.'}</h2><p>{filtered ? 'Try another search or remove a tag filter.' : 'Add a family favorite, or ask your agent to bring in a recipe you want to try.'}</p>{!filtered && <Link href="/connections" className="quiet-link underline">Connect your agent</Link>}</section>}
    <footer className="book-footer"><span>Recipes are a starting point.<br />The notes make them ours.</span>{nextCursor !== null && <Button asChild variant="outline"><Link href={bookHref({ query, tag, cursor: nextCursor }, demo)}>More recipes</Link></Button>}</footer>
  </main>;
}
