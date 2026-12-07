import { createElement, type ReactNode, type AnchorHTMLAttributes } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/components/recipe-editor', () => ({ RecipeEditor: () => null }));
vi.mock('next/link', () => ({ default: ({ href, children, ...props }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => createElement('a', { ...props, href }, children) }));
import { Book } from '@/components/book';
import { bookHref } from '@/lib/book-query';
import { demoRecipe, demoRecipes, demoRecipeDetails, getDemoRecipeDetail, searchDemoRecipes } from '@/components/demo-data';

describe('recipe index and tag navigation', () => {
  it('shows authored descriptions and creation/update attribution with separate title and tag links', () => {
    const html = renderToStaticMarkup(createElement(Book, { recipes: demoRecipes, nextCursor: null }));
    expect(html).toContain(demoRecipes[0].description);
    expect(html).toContain('Added by Alex'); expect(html).toContain('Updated by Sam');
    expect(html).not.toContain('Version 2'); expect(html).not.toContain('kitchen notes');
    expect(html).not.toContain('The family notebook');
    expect(html.match(/<article /g)).toHaveLength(4);
    expect(html).toContain(`href="/recipes/${demoRecipe.recipe.id}"`);
    expect(html).toContain('href="/?tag=weekend"');
    expect(/<a\b[^>]*>(?:(?!<\/a>).)*<a\b/s.test(html)).toBe(false);
  });
  it('shows only original attribution for an unedited recipe', () => {
    const html = renderToStaticMarkup(createElement(Book, { recipes: [demoRecipes[2]], nextCursor: null }));
    expect(html).toContain('Added by Sam'); expect(html).not.toContain('Updated by');
  });
  it('keeps filters during pagination and search while tag changes start at the first page', () => {
    const html = renderToStaticMarkup(createElement(Book, { recipes: [demoRecipes[1]], query: 'lentil', tag: 'weeknight', nextCursor: 20 }));
    expect(html).toContain('type="hidden" name="tag" value="weeknight"');
    expect(html).toContain('href="/?query=lentil&amp;tag=weeknight&amp;cursor=20"');
    expect(html).toContain('href="/?query=lentil&amp;tag=soup"');
    expect(html).toContain('aria-label="Remove weeknight tag filter"');
    expect(html).toContain('href="/?query=lentil"');
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Clear all<\/a>/);
  });
  it('encodes tags safely and keeps demo navigation on the demo route', () => {
    expect(bookHref({ query: 'soup & bread', tag: 'to try', cursor: 20 }, true)).toBe('/demo?query=soup+%26+bread&tag=to+try&cursor=20');
    expect(bookHref({ query: 'soup' })).toBe('/?query=soup');
    expect(bookHref({}, true)).toBe('/demo');
  });
  it('combines demo query and tags and searches authored background and cooking notes', () => {
    expect(searchDemoRecipes('', 'weeknight')).toHaveLength(2);
    expect(searchDemoRecipes('lemon', 'weeknight').map(recipe => recipe.title)).toEqual(['Lemon pasta for two']);
    expect(searchDemoRecipes('proportions', 'weekend').map(recipe => recipe.title)).toEqual(['The weekend pizza']);
    expect(searchDemoRecipes('scorched', 'weekend')).toHaveLength(1);
    expect(searchDemoRecipes('lemon', 'weekend')).toHaveLength(0);
  });
  it('groups matching variations into one dish and identifies the matching method', () => {
    const result = searchDemoRecipes('manufacturer', '', 'en');
    expect(result).toHaveLength(1);
    expect(result[0].family?.variations).toHaveLength(3);
    expect(result[0].matchingVariations?.map(variation => variation.name)).toEqual(['Pressure cooker']);
    expect(result[0].id).toBe(result[0].family?.defaultRecipeId);
    expect(searchDemoRecipes('feijão', '', 'pt-BR')).toHaveLength(1);
  });
  it('shows only a translation of the selected revision and preserves original content and journal text', () => {
    const base = demoRecipeDetails.find(detail => detail.variationName === 'Stovetop')!;
    const original = structuredClone(base);
    const translated = getDemoRecipeDetail(base.recipe.id, 'pt-BR')!;
    expect(translated.translationStatus).toBe('available');
    expect(translated.translation?.recipeVersion).toBe(base.recipe.version);
    expect(translated.translation?.variationName).toBe('Panela comum');
    expect(translated.recipe).toEqual(original.recipe);
    expect(translated.notes).toEqual(original.notes);
    const altitude = demoRecipeDetails.find(detail => detail.variationName === 'High altitude')!;
    const stale = getDemoRecipeDetail(altitude.recipe.id, 'pt-BR')!;
    expect(stale.translationStatus).toBe('stale');
    expect(stale.translation).toBeNull();
    expect(stale.availableTranslations).toEqual([]);
    expect(stale.recipe.body).toContain('Allow more cooking time');
    expect(getDemoRecipeDetail(base.recipe.id, 'en')?.translationStatus).toBe('original');
  });
  it('renders a saved translation without substituting an original description when the translated description is empty', () => {
    const base = demoRecipeDetails.find(detail => detail.variationName === 'Stovetop')!;
    const detail = getDemoRecipeDetail(base.recipe.id, 'es')!;
    const recipe = { ...demoRecipes.find(item => item.id === base.recipe.id)!, translationStatus: 'available' as const, translation: { ...detail.translation!, description: '' } };
    const html = renderToStaticMarkup(createElement(Book, { recipes: [recipe], nextCursor: null }));
    expect(html).toContain(detail.translation!.title);
    expect(html).not.toContain(base.recipe.description);
  });
});
