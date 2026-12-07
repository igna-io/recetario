import type { RecipeDetail, RecipeSummary, RecipeLocale, RecipeTranslation } from '@/lib/contracts';

// Fictional examples used only by /demo; they never enter the household database.
export const demoRecipe: RecipeDetail = {
  currentVersion: 2, nextNotesCursor: null, family: null, variationName: null, derivedFrom: null, translation: null, translationStatus: 'original', availableTranslations: [],
  provenance: { createdAt: '2026-11-20T17:00:00Z', createdById: 'demo-alex', createdByName: 'Alex', updatedAt: '2026-11-22T17:00:00Z', updatedById: 'demo-sam', updatedByName: 'Sam' },
  recipe: {
    id: '00000000-0000-4000-8000-000000000001', version: 2, originalLanguage: 'en', title: 'The weekend pizza',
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
  currentVersion: 3, nextNotesCursor: null, family: null, variationName: null, derivedFrom: null, translation: null, translationStatus: 'original', availableTranslations: [],
  provenance: { createdAt: '2026-11-15T18:00:00Z', createdById: 'demo-sam', createdByName: 'Sam', updatedAt: '2026-11-27T19:00:00Z', updatedById: 'demo-alex', updatedByName: 'Alex' },
  recipe: {
    id: '00000000-0000-4000-8000-000000000002', version: 3, originalLanguage: 'es', title: 'Lentejas de la casa',
    description: 'Lentejas suaves con zanahoria, comino y un toque de limón al servir. De esas comidas que quedan todavía mejor al día siguiente.',
    background: 'Una versión sencilla de la receta del [cuaderno familiar][cuaderno]. La última vez añadimos el limón al final para que se notara más.\n\nNos gusta que quede caldosa: si espesa demasiado, añadimos agua poco a poco.',
    createdAt: '2026-11-27T19:00:00Z', authorId: 'demo-alex', authorName: 'Alex', tags: ['weeknight', 'soup', 'family'],
    body: 'Para 4 porciones\n\n## Ingredientes\n\n| Ingrediente | Cantidad |\n| --- | --- |\n| Lentejas secas | 1 taza |\n| Cebolla | 1 pequeña |\n| Zanahorias | 2 |\n| Ajo | 2 dientes |\n| Comino | ½ cucharadita |\n| Agua | 4 tazas, más si hace falta |\n| Limón, aceite y sal | Al gusto |\n\n## Preparación\n\n1. Enjuagar las lentejas. Picar la cebolla, las zanahorias y el ajo.\n2. Sofreír la cebolla y la zanahoria en un poco de aceite hasta que se ablanden. Añadir el ajo y el comino.\n3. Incorporar las lentejas y el agua. Cocinar a fuego suave hasta que las lentejas estén tiernas; añadir agua si hace falta.\n4. Ajustar la sal. Servir con limón.\n\nLa base viene del [cuaderno familiar][cuaderno].',
    sources: [{ id: 'cuaderno', name: 'Cuaderno familiar', contribution: 'La receta base y las proporciones.', text: 'Ejemplo ficticio: una taza de lentejas, cebolla, dos zanahorias, ajo, comino y cuatro tazas de agua. Cocinar hasta que estén suaves.' }],
  },
  notes: [{ id: 'lentil-note', recipeId: '00000000-0000-4000-8000-000000000002', body: 'Quedaron más espesas al recalentarlas. Un chorrito de agua fue suficiente; no hizo falta más sal.', cookedOn: '2026-11-28', recipeVersion: 3, createdAt: '2026-11-28T20:00:00Z', authorId: 'demo-sam', authorName: 'Sam', sources: [] }],
}, {
  currentVersion: 1, nextNotesCursor: null, family: null, variationName: null, derivedFrom: null, translation: null, translationStatus: 'original', availableTranslations: [],
  provenance: { createdAt: '2026-11-29T18:00:00Z', createdById: 'demo-sam', createdByName: 'Sam', updatedAt: '2026-11-29T18:00:00Z', updatedById: 'demo-sam', updatedByName: 'Sam' },
  recipe: {
    id: '00000000-0000-4000-8000-000000000003', version: 1, originalLanguage: 'en', title: 'Lemon pasta for two',
    description: 'A bright, buttery pasta with lemon zest and Parmesan. A short ingredient list for an evening when we want something simple.',
    background: '', createdAt: '2026-11-29T18:00:00Z', authorId: 'demo-sam', authorName: 'Sam', tags: ['weeknight', 'pasta', 'to try'],
    body: 'Serves 2\n\n## Ingredients\n\n- 200 g spaghetti\n- 30 g butter\n- 1 lemon, zest and juice\n- 40 g finely grated Parmesan\n- Salt and black pepper\n\n## Method\n\n1. Cook the pasta in salted water. Reserve a mug of the cooking water before draining.\n2. Melt the butter gently with the lemon zest. Add a splash of pasta water.\n3. Toss in the pasta. Take the pan off the heat and add the Parmesan a little at a time, loosening with pasta water as needed.\n4. Add lemon juice and pepper to taste. Serve straight away.', sources: [],
  }, notes: [],
}];

const beansId = '00000000-0000-4000-8000-000000000004';
const pressureId = '00000000-0000-4000-8000-000000000005';
const altitudeId = '00000000-0000-4000-8000-000000000006';
const beanFamily = { id: '00000000-0000-4000-8000-000000000010', defaultRecipeId: beansId, variations: [{ id: beansId, name: 'Stovetop', currentVersion: 1 }, { id: pressureId, name: 'Pressure cooker', currentVersion: 1 }, { id: altitudeId, name: 'High altitude', currentVersion: 2 }] };
const beans: RecipeDetail = {
  currentVersion: 1, nextNotesCursor: null, family: beanFamily, variationName: 'Stovetop', derivedFrom: null, translation: null, translationStatus: 'original', availableTranslations: [],
  provenance: { createdAt: '2026-12-01T18:00:00Z', createdById: 'demo-sam', createdByName: 'Sam', updatedAt: '2026-12-01T18:00:00Z', updatedById: 'demo-sam', updatedByName: 'Sam' },
  recipe: { id: beansId, version: 1, originalLanguage: 'en', title: 'A pot of white beans', description: 'Soft white beans with onion and bay. Three ways of making the same quiet supper.',
    body: 'Serves 4\n\n## Ingredients\n\n| Ingredient | Amount |\n| --- | --- |\n| Dried white beans | 250 g |\n| Water | 1 litre, plus more as needed |\n| Onion | 1 |\n| Bay leaf | 1 |\n| Salt and olive oil | To taste |\n\n## Method\n\n1. Soak the beans overnight, then drain.\n2. Put the beans, water, onion, and bay leaf in a pot. Bring to a boil, then simmer until tender.\n3. Add water as needed to keep the beans covered. Season and finish with olive oil.\n\nBased on our [kitchen notebook][bean-notebook].',
    background: 'A fictional kitchen example. The stovetop recipe is the starting point; the pressure-cooker and high-altitude recipes keep their own instructions and notes.', tags: ['beans', 'make ahead'], sources: [{ id: 'bean-notebook', name: 'Kitchen notebook', contribution: 'The starting ingredient list.', text: 'Fictional example: 250 g white beans, 1 litre water, one onion, one bay leaf. Soak before cooking. Season to taste.' }], createdAt: '2026-12-01T18:00:00Z', authorId: 'demo-sam', authorName: 'Sam' },
  notes: [{ id: '00000000-0000-4000-8000-000000000020', recipeId: beansId, body: 'Na próxima vez, guardar um pouco do caldo para reaquecer. Ficou ótimo no dia seguinte.', cookedOn: '2026-12-02', recipeVersion: 1, sources: [], createdAt: '2026-12-02T20:00:00Z', authorId: 'demo-alex', authorName: 'Alex' }],
};
const pressure: RecipeDetail = { ...beans, variationName: 'Pressure cooker', derivedFrom: { recipeId: beansId, version: 1 }, recipe: { ...beans.recipe, id: pressureId, description: 'The same beans, adapted for a pressure cooker.', body: beans.recipe.body.replace('Put the beans, water, onion, and bay leaf in a pot. Bring to a boil, then simmer until tender.', 'Put the soaked beans, water, onion, and bay leaf in the pressure cooker. Use its bean setting and follow the manufacturer’s filling and pressure-release instructions.').replace('Add water as needed to keep the beans covered.', 'Check that the beans are tender after releasing the pressure. Simmer uncovered if the broth needs reducing.'), background: 'Copied from the stovetop recipe. This variation keeps its own pressure-cooker method.' }, notes: [] };
const altitude: RecipeDetail = { ...beans, currentVersion: 2, variationName: 'High altitude', derivedFrom: { recipeId: beansId, version: 1 }, provenance: { ...beans.provenance, updatedAt: '2026-12-04T18:00:00Z', updatedById: 'demo-alex', updatedByName: 'Alex' }, recipe: { ...beans.recipe, id: altitudeId, version: 2, createdAt: '2026-12-04T18:00:00Z', authorId: 'demo-alex', authorName: 'Alex', description: 'A slower stovetop variation, with extra attention to the water level.', body: beans.recipe.body.replace('Add water as needed to keep the beans covered.', 'Allow more cooking time. Check the beans regularly and add water to keep them covered; judge readiness by tenderness.'), background: 'A separate high-altitude experiment. The latest revision adds a reminder to check tenderness instead of relying on a fixed time.' }, notes: [] };
demoRecipeDetails.push(beans, pressure, altitude);

const translatedBeans = {
  es: { title: 'Una olla de alubias blancas', description: 'Alubias tiernas con cebolla y laurel. Tres formas de preparar una cena sencilla.', background: 'Un ejemplo ficticio de cocina. La receta en olla es el punto de partida; las variaciones para olla a presión y gran altitud conservan sus propias instrucciones y notas.', body: 'Para 4 porciones\n\n## Ingredientes\n\n| Ingrediente | Cantidad |\n| --- | --- |\n| Alubias blancas secas | 250 g |\n| Agua | 1 litro, más si hace falta |\n| Cebolla | 1 |\n| Hoja de laurel | 1 |\n| Sal y aceite de oliva | Al gusto |\n\n## Preparación\n\n1. Remojar las alubias durante la noche y escurrir.\n2. Poner las alubias, el agua, la cebolla y el laurel en una olla. Llevar a ebullición y cocinar a fuego suave hasta que estén tiernas.\n3. Añadir agua según haga falta para cubrirlas. Sazonar y terminar con aceite de oliva.\n\nBasada en nuestro [cuaderno de cocina][bean-notebook].' },
  'pt-BR': { title: 'Uma panela de feijão branco', description: 'Feijão branco macio com cebola e louro. Três jeitos de preparar um jantar simples.', background: 'Um exemplo fictício de cozinha. A receita na panela comum é o ponto de partida; as variações na pressão e em altitude elevada mantêm suas próprias instruções e notas.', body: 'Serve 4 pessoas\n\n## Ingredientes\n\n| Ingrediente | Quantidade |\n| --- | --- |\n| Feijão branco seco | 250 g |\n| Água | 1 litro, mais se necessário |\n| Cebola | 1 |\n| Folha de louro | 1 |\n| Sal e azeite | A gosto |\n\n## Preparo\n\n1. Deixe o feijão de molho durante a noite e escorra.\n2. Coloque o feijão, a água, a cebola e o louro em uma panela. Leve à fervura e cozinhe em fogo baixo até ficar macio.\n3. Acrescente água conforme necessário para cobrir o feijão. Tempere e finalize com azeite.\n\nBaseado no nosso [caderno de cozinha][bean-notebook].' },
};
const demoTranslations: RecipeTranslation[] = (['es', 'pt-BR'] as const).flatMap(locale => {
  const base = { ...translatedBeans[locale], recipeId: beansId, recipeVersion: 1, locale, translationRevision: 1, variationName: locale === 'es' ? 'Olla normal' : 'Panela comum', createdAt: '2026-12-03T18:00:00Z', authorId: 'demo-alex', authorName: 'Alex' };
  const pressureText = locale === 'es' ? 'Poner las alubias remojadas, el agua, la cebolla y el laurel en la olla a presión. Usar su programa para legumbres y seguir las instrucciones del fabricante sobre llenado y liberación de presión. Comprobar que estén tiernas; reducir el caldo sin tapa si hace falta. Sazonar y terminar con aceite de oliva.' : 'Coloque o feijão demolhado, a água, a cebola e o louro na panela de pressão. Use o programa para feijão e siga as instruções do fabricante sobre enchimento e liberação de pressão. Confira se está macio; reduza o caldo sem tampa se necessário. Tempere e finalize com azeite.';
  return [base, { ...base, recipeId: pressureId, variationName: locale === 'es' ? 'Olla a presión' : 'Panela de pressão', description: locale === 'es' ? 'Las mismas alubias, adaptadas para olla a presión.' : 'O mesmo feijão, adaptado para a panela de pressão.', background: locale === 'es' ? 'Copiada de la receta en olla normal. Esta variación conserva su propio método en olla a presión.' : 'Copiada da receita na panela comum. Esta variação mantém seu próprio método na pressão.', body: base.body.slice(0, base.body.indexOf(locale === 'es' ? '2. Poner' : '2. Coloque')) + `2. ${pressureText}\n\n` + (locale === 'es' ? 'Basada en nuestro [cuaderno de cocina][bean-notebook].' : 'Baseado no nosso [caderno de cozinha][bean-notebook].') }, { ...base, recipeId: altitudeId, variationName: locale === 'es' ? 'Gran altitud' : 'Altitude elevada' }];
});

export function getDemoRecipeDetail(id: string, locale: RecipeLocale = 'en'): RecipeDetail | undefined {
  const detail = demoRecipeDetails.find(item => item.recipe.id === id); if (!detail) return;
  const translations = demoTranslations.filter(item => item.recipeId === id && item.recipeVersion === detail.recipe.version);
  const translation = translations.find(item => item.locale === locale) || null;
  const translationStatus = detail.recipe.originalLanguage === locale ? 'original' : translation ? 'available' : demoTranslations.some(item => item.recipeId === id && item.locale === locale) ? 'stale' : 'missing';
  return { ...detail, translation, translationStatus, availableTranslations: translations.map(({ locale, recipeVersion, translationRevision }) => ({ locale, recipeVersion, translationRevision })), family: detail.family ? { ...detail.family, variations: detail.family.variations.map(variation => ({ ...variation, translatedName: demoTranslations.find(item => item.recipeId === variation.id && item.recipeVersion === variation.currentVersion && item.locale === locale)?.variationName || null })) } : null };
}
function summary(detail: RecipeDetail): RecipeSummary {
  return { id: detail.recipe.id, title: detail.recipe.title, description: detail.recipe.description, tags: detail.recipe.tags, version: detail.currentVersion, updatedAt: detail.provenance.updatedAt, sourceNames: detail.recipe.sources.map(source => source.name), noteCount: detail.notes.length, provenance: detail.provenance, family: detail.family, variationName: detail.variationName, translationStatus: detail.translationStatus, translation: detail.translation };
}
export const demoRecipes: RecipeSummary[] = demoRecipeDetails.filter(detail => !detail.family || detail.recipe.id === detail.family.defaultRecipeId).map(summary);
export function searchDemoRecipes(query = '', tag = '', locale: RecipeLocale = 'en') {
  const normalized = query.trim().toLowerCase(); const groups = new Map<string, RecipeSummary>();
  for (const original of demoRecipeDetails) {
    const detail = getDemoRecipeDetail(original.recipe.id, locale)!;
    const searchable = [detail.recipe.title, detail.recipe.description, detail.recipe.background, detail.recipe.body, detail.variationName, detail.recipe.tags.join(' '), detail.recipe.sources.map(source => source.name).join(' '), detail.notes.map(note => note.body).join(' '), detail.translation?.title, detail.translation?.description, detail.translation?.body, detail.translation?.background, detail.translation?.variationName].join(' ').toLowerCase();
    if ((normalized && !searchable.includes(normalized)) || (tag && !detail.recipe.tags.includes(tag.toLowerCase()))) continue;
    const groupId = detail.family?.id || detail.recipe.id;
    if (!groups.has(groupId)) groups.set(groupId, { ...summary(getDemoRecipeDetail(detail.family?.defaultRecipeId || detail.recipe.id, locale)!), matchingVariations: [] });
    const match = detail.family?.variations.find(item => item.id === detail.recipe.id);
    if (match) groups.get(groupId)!.matchingVariations!.push(match);
  }
  return [...groups.values()];
}
