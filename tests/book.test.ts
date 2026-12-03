import { createElement, type ReactNode, type AnchorHTMLAttributes } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/components/recipe-editor', () => ({ RecipeEditor: () => null }));
vi.mock('next/link', () => ({ default: ({ href, children, ...props }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => createElement('a', { ...props, href }, children) }));
import { Book } from '@/components/book';
import { bookHref } from '@/lib/book-query';
import { demoRecipe, demoRecipes, searchDemoRecipes } from '@/components/demo-data';

describe('recipe index and tag navigation', () => {
  it('shows authored descriptions and creation/update attribution with separate title and tag links', () => {
    const html = renderToStaticMarkup(createElement(Book, { recipes: demoRecipes, nextCursor: null }));
    expect(html).toContain(demoRecipes[0].description);
    expect(html).toContain('Added by Alex'); expect(html).toContain('Updated by Sam');
    expect(html).not.toContain('Version 2'); expect(html).not.toContain('kitchen notes');
    expect(html).not.toContain('The family notebook');
    expect(html.match(/<article /g)).toHaveLength(3);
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
});
