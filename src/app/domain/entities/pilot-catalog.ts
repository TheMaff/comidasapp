import type { Dish } from './dish';
import type { PilotDish, Preparation } from './pilot-week';

export type QuantityBasis = 'per-serving' | 'whole-recipe';

function group(tags: string[], field: string): string {
    return (tags.find(tag => tag.trim().toLowerCase().startsWith(field + ':'))?.split(':').slice(1).join(':') ?? '')
        .trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function adaptPilotCatalog(
    catalog: readonly Pick<Dish, 'id' | 'name' | 'servings' | 'ingredients' | 'tags'>[],
    basis: QuantityBasis,
) {
    const dishes: PilotDish[] = [];
    const preparations: Preparation[] = [];
    const excluded: string[] = [];

    for (const recipe of catalog) {
        const name = (typeof recipe.name === 'string' && recipe.name.trim()) || 'Plato sin nombre';
        const ingredients = recipe.ingredients;
        if (typeof recipe.id !== 'string' || !recipe.id || !ingredients.length || ingredients.some(ingredient =>
            typeof ingredient?.name !== 'string' || !ingredient.name.trim()
            || typeof ingredient?.unit !== 'string' || !ingredient.unit.trim()
            || !Number.isFinite(ingredient.amount) || ingredient.amount < 0
        ) || (basis === 'whole-recipe' && (!Number.isFinite(recipe.servings) || recipe.servings <= 0))) {
            excluded.push(name);
            continue;
        }
        const divisor = basis === 'whole-recipe' ? recipe.servings : 1;
        const id = 'catalog:' + recipe.id;
        dishes.push({
            id, name,
            side: group(recipe.tags, 'acompañamiento'),
            protein: group(recipe.tags, 'proteína'),
            common: [id], regular: [], simple: [],
        });
        preparations.push({
            id, name,
            ingredients: ingredients.map(item => ({
                name: item.name.trim(), unit: item.unit.trim(), amount: item.amount / divisor,
            })),
        });
    }

    dishes.sort((a, b) => a.name.localeCompare(b.name, 'es-CL'));
    return { dishes, preparations, excluded };
}
