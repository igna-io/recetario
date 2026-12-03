import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RecipeMarkdown } from '../src/components/recipe-markdown';

describe('recipe rendering', () => {
  it('links named citations to the exact note snapshot instead of the current recipe source', () => {
    const html = renderToStaticMarkup(createElement(RecipeMarkdown, {body: 'Try [the original method][dough].', sources: [{ id: 'dough', name: 'Dough method' }], prefix: 'note-old-source-'}));
    expect(html).toContain('href="#note-old-source-dough"');
    expect(html).not.toContain('href="#source-dough"');
  });

  it('does not execute imported HTML or render remote tracking images', () => {
    const html = renderToStaticMarkup(createElement(RecipeMarkdown, { body: '<script>alert(1)</script>\n\n[unsafe](javascript:alert(1))\n\n![tracking](https://example.com/pixel.png)\n\nOrdinary recipe text.' }));
    expect(html).not.toContain('<script');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('<img');
    expect(html).toContain('Ordinary recipe text.');
  });
});
