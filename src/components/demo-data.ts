import type { RecipeDetail, RecipeSummary } from '@/lib/contracts';

// Fictional examples used only by /demo; they never enter the household database.
export const demoRecipe: RecipeDetail = {
  currentVersion: 2, nextNotesCursor: null,
  provenance: { createdAt: '2026-11-20T17:00:00Z', createdById: 'demo-alex', createdByName: 'Alex', updatedAt: '2026-11-22T17:00:00Z', updatedById: 'demo-sam', updatedByName: 'Sam' },
  recipe: {
    id: '00000000-0000-4000-8000-000000000001', version: 2, title: 'The weekend pizza',
    description: 'An overnight dough with an airy edge, a crisp base, and just enough sauce. Start on Friday; make a slow lunch of it on Saturday.',
    background: 'The starting proportions come from the [family notebook][family-notebook]. We kept the ingredient list and borrowed the slower schedule from our [overnight fermentation notes][overnight-rest].\n\nThe change we want to keep: **give the dough time, and go lightly on the toppings**. There is still room to experiment with the bake.',
    createdAt: '2026-11-22T17:00:00Z', authorId: 'demo-sam', authorName: 'Sam', tags: ['pizza', 'weekend'],
    body: 'Makes 2 pizzas · Start the day before\n\n## Ingredients\n\n| Ingredient | Amount | Notes |\n| --- | --- | --- |\n| Bread flour | 500 g | Plus a little for shaping |\n| Water | 325 g | Room temperature |\n| Fine salt | 10 g | |\n| Instant yeast | 2 g | |\n| Tomato sauce | To taste | Keep the layer thin |\n| Mozzarella & basil | To finish | Drain the cheese well |\n\n## Method\n\n1. Mix the flour, water, and yeast until no dry flour remains. Rest for **20 minutes**.\n2. Add the salt and knead until smooth. The dough should feel soft and a little tacky.\n3. Cover and refrigerate overnight. This longer rest comes from our [fermentation notes][overnight-rest].\n4. Divide into two balls. Let them come to room temperature for about **2 hours**.\n5. Heat the oven and baking steel thoroughly. Stretch each dough ball gently, keeping the edge airy.\n6. Top lightly and bake until the crust is deeply golden. Finish with fresh basil.\n\n> Watch the base as well as the top. The exact bake depends on the oven and how long the steel has been heating.',
    sources: [
      { id: 'family-notebook', name: 'The family notebook', contribution: 'The original dough proportions.', text: 'Sample source material\n\n500 g flour, 325 g water, 10 g salt, 2 g yeast. Mix, rest, knead, and let rise before shaping.\n\nThis is fictional example content for the cookbook preview.' },
      { id: 'overnight-rest', name: 'Notes on the overnight rest', contribution: 'A slower fermentation and a lighter hand with the toppings.', text: 'Sample source material\n\nAn overnight rest in the fridge makes the dough easier to fit into a weekend. Let the dough warm before stretching.\n\nThis is fictional example content for the cookbook preview.' },
    ],
  },
  notes: [
    { id: 'example-note-3', recipeId: '00000000-0000-4000-8000-000000000001', body: 'Next time, try the first pizza with a little less cheese. The second one always gets the better bake—give the steel a few minutes to recover between pizzas.', cookedOn: null, recipeVersion: null, createdAt: '2026-11-24T16:00:00Z', authorId: 'demo-sam', authorName: 'Sam', sources: [] },
    {
      id: 'example-note-2', recipeId: '00000000-0000-4000-8000-000000000001', body: 'The [overnight rest][overnight-rest] was worth it. Easier to stretch and a much better edge.\n\n| This time | What happened | Next time |\n| --- | --- | --- |\n| Dough out for 2 hours | Stretched easily | Keep this timing |\n| Generous sauce | Centre stayed soft | Use a thinner layer |\n| Basil before baking | A little scorched | Add it at the end |',
      cookedOn: '2026-11-22', recipeVersion: 2, createdAt: '2026-11-23T00:00:00Z', authorId: 'demo-alex', authorName: 'Alex',
      sources: [{ id: 'overnight-rest', name: 'Notes on the overnight rest', contribution: 'The timing we tried this time.', text: 'Sample source material: refrigerate overnight, then let the dough warm for about 2 hours before stretching.' }],
    },
    { id: 'example-note-1', recipeId: '00000000-0000-4000-8000-000000000001', body: 'First try: good flavour, but the dough fought back when we stretched it.\n\n- Let it rest longer before shaping.\n- Keep the edge a little thicker.\n- A little olive oil on our hands helped.', cookedOn: '2026-11-20', recipeVersion: 1, createdAt: '2026-11-20T21:00:00Z', authorId: 'demo-sam', authorName: 'Sam', sources: [] },
  ],
};

export const demoRecipeDetails: RecipeDetail[] = [demoRecipe, {
  currentVersion: 3, nextNotesCursor: null,
  provenance: { createdAt: '2026-11-15T18:00:00Z', createdById: 'demo-sam', createdByName: 'Sam', updatedAt: '2026-11-27T19:00:00Z', updatedById: 'demo-alex', updatedByName: 'Alex' },
  recipe: {
    id: '00000000-0000-4000-8000-000000000002', version: 3, title: 'Lentejas de la casa',
    description: 'Lentejas suaves con zanahoria, comino y un toque de limón al servir. De esas comidas que quedan todavía mejor al día siguiente.',
    background: 'Una versión sencilla de la receta del [cuaderno familiar][cuaderno]. La última vez añadimos el limón al final para que se notara más.\n\nNos gusta que quede caldosa: si espesa demasiado, añadimos agua poco a poco.',
    createdAt: '2026-11-27T19:00:00Z', authorId: 'demo-alex', authorName: 'Alex', tags: ['weeknight', 'soup', 'family'],
    body: 'Para 4 porciones\n\n## Ingredientes\n\n| Ingrediente | Cantidad |\n| --- | --- |\n| Lentejas secas | 1 taza |\n| Cebolla | 1 pequeña |\n| Zanahorias | 2 |\n| Ajo | 2 dientes |\n| Comino | ½ cucharadita |\n| Agua | 4 tazas, más si hace falta |\n| Limón, aceite y sal | Al gusto |\n\n## Preparación\n\n1. Enjuagar las lentejas. Picar la cebolla, las zanahorias y el ajo.\n2. Sofreír la cebolla y la zanahoria en un poco de aceite hasta que se ablanden. Añadir el ajo y el comino.\n3. Incorporar las lentejas y el agua. Cocinar a fuego suave hasta que las lentejas estén tiernas; añadir agua si hace falta.\n4. Ajustar la sal. Servir con limón.\n\nLa base viene del [cuaderno familiar][cuaderno].',
    sources: [{ id: 'cuaderno', name: 'Cuaderno familiar', contribution: 'La receta base y las proporciones.', text: 'Ejemplo ficticio: una taza de lentejas, cebolla, dos zanahorias, ajo, comino y cuatro tazas de agua. Cocinar hasta que estén suaves.' }],
  },
  notes: [{ id: 'lentil-note', recipeId: '00000000-0000-4000-8000-000000000002', body: 'Quedaron más espesas al recalentarlas. Un chorrito de agua fue suficiente; no hizo falta más sal.', cookedOn: '2026-11-28', recipeVersion: 3, createdAt: '2026-11-28T20:00:00Z', authorId: 'demo-sam', authorName: 'Sam', sources: [] }],
}, {
  currentVersion: 1, nextNotesCursor: null,
  provenance: { createdAt: '2026-11-29T18:00:00Z', createdById: 'demo-sam', createdByName: 'Sam', updatedAt: '2026-11-29T18:00:00Z', updatedById: 'demo-sam', updatedByName: 'Sam' },
  recipe: {
    id: '00000000-0000-4000-8000-000000000003', version: 1, title: 'Lemon pasta for two',
    description: 'A bright, buttery pasta with lemon zest and Parmesan. A short ingredient list for an evening when we want something simple.',
    background: '', createdAt: '2026-11-29T18:00:00Z', authorId: 'demo-sam', authorName: 'Sam', tags: ['weeknight', 'pasta', 'to try'],
    body: 'Serves 2\n\n## Ingredients\n\n- 200 g spaghetti\n- 30 g butter\n- 1 lemon, zest and juice\n- 40 g finely grated Parmesan\n- Salt and black pepper\n\n## Method\n\n1. Cook the pasta in salted water. Reserve a mug of the cooking water before draining.\n2. Melt the butter gently with the lemon zest. Add a splash of pasta water.\n3. Toss in the pasta. Take the pan off the heat and add the Parmesan a little at a time, loosening with pasta water as needed.\n4. Add lemon juice and pepper to taste. Serve straight away.', sources: [],
  }, notes: [],
}];

export const demoRecipes: RecipeSummary[] = demoRecipeDetails.map(detail => ({
  id: detail.recipe.id, title: detail.recipe.title, description: detail.recipe.description,
  tags: detail.recipe.tags, version: detail.currentVersion, updatedAt: detail.provenance.updatedAt,
  sourceNames: detail.recipe.sources.map(source => source.name), noteCount: detail.notes.length, provenance: detail.provenance,
}));

export function searchDemoRecipes(query = '', tag = '') {
  const normalized = query.trim().toLowerCase();
  return demoRecipes.filter((recipe, index) => {
    const detail = demoRecipeDetails[index];
    const searchable = [recipe.title, recipe.description, detail.recipe.background, detail.recipe.body, recipe.tags.join(' '), recipe.sourceNames.join(' '), detail.notes.map(note => note.body).join(' ')].join(' ').toLowerCase();
    return (!normalized || searchable.includes(normalized)) && (!tag || recipe.tags.includes(tag.toLowerCase()));
  });
}
