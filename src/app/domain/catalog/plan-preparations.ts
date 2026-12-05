import type { Dish } from '../entities/dish';
import { MealPlan, isHomeLunch } from '../entities/meal-plan';
import { adaptPilotCatalog, preparationKey } from '../entities/pilot-catalog';
import { PilotDish, PilotIngredient, ingredientsForPortions } from '../entities/pilot-week';
import { servingOptions } from './meal-variants';
import { PREPARATIONS, starterDishFor } from './starter-recipes';

export function plannedRecipeIds(plan: MealPlan) {
    return [...new Set(plan.assignments.filter(isHomeLunch).flatMap(assignment => assignment.memberServings
        ? assignment.memberServings.flatMap(serving => serving.mode === 'absent' ? []
            : serving.sideDishId ? [assignment.dishId, serving.sideDishId] : [assignment.dishId])
        : [assignment.dishId]))];
}

export function preparationsForPlan(plan: MealPlan, dishes: ReadonlyMap<string, Dish>) {
    const wholeDishes = adaptPilotCatalog([...dishes.values()], 'per-serving');
    const wholeById = new Map(wholeDishes.dishes.map(dish => [dish.id, dish]));
    const perId = new Map<string, PilotDish>();
    for (const dish of dishes.values()) {
        const variant = starterDishFor(dish) || wholeById.get('catalog:' + dish.id);
        if (variant) perId.set(dish.id, variant);
    }
    const { regular, withoutSides, simple } = plan.portions;
    const portionsByPrep = new Map<string, number>();
    const usage = new Map<string, Set<string>>();
    const add = (date: string, ids: readonly string[], portions: number) => {
        if (portions <= 0) return;
        for (const id of new Set(ids)) {
            portionsByPrep.set(id, (portionsByPrep.get(id) ?? 0) + portions);
            if (!usage.has(id)) usage.set(id, new Set());
            usage.get(id)!.add(date);
        }
    };
    const variantWarnings: {date: string; name: string}[] = [];
    for (const { date, dishId, memberServings } of plan.assignments.filter(isHomeLunch)) {
        const dish = perId.get(dishId);
        if (!memberServings) {
            if (!dish) continue;
            add(date, [...dish.common, ...dish.regular, ...(dish.sides ?? [])], regular);
            add(date, [...dish.common, ...dish.regular], withoutSides);
            add(date, [...dish.common, ...dish.simple], simple);
            continue;
        }
        const recipe = dishes.get(dishId);
        const available = new Set(recipe ? servingOptions(recipe).map(option => option.value) : []);
        let needsReview = false;
        for (const { mode, sideDishId } of memberServings) {
            if (mode === 'absent') continue;
            if (recipe && !available.has(mode)) needsReview = true;
            add(date, [
                ...(available.has(mode) ? [
                    ...(dish?.common ?? []),
                    ...(mode === 'simple' ? dish?.simple ?? [] : mode === 'base' ? [] : dish?.regular ?? []),
                    ...(mode === 'regular' ? dish?.sides ?? [] : []),
                ] : []),
                ...(sideDishId ? wholeById.get('catalog:' + sideDishId)?.common ?? [] : []),
            ], 1);
        }
        if (recipe && needsReview) variantWarnings.push({date, name:recipe.name});
    }
    const allPreparations = [...PREPARATIONS, ...wholeDishes.preparations];
    const { ingredients } = ingredientsForPortions(allPreparations, portionsByPrep);
    const knownKeys = new Map(PREPARATIONS.map(prep => [preparationKey(prep.name), prep.id]));
    const groups = new Map<string, {name: string; portions: number; dates: Set<string>; ingredients: Map<string, PilotIngredient>}>();
    for (const prep of allPreparations) {
        const portions = portionsByPrep.get(prep.id);
        if (!portions) continue;
        const key = prep.sharedKey ? knownKeys.get(prep.sharedKey) ?? 'batch:' + prep.sharedKey : prep.id;
        const group = groups.get(key) ?? {name: prep.name, portions: 0, dates: new Set<string>(), ingredients: new Map<string, PilotIngredient>()};
        group.portions += portions;
        for (const date of usage.get(prep.id) ?? []) group.dates.add(date);
        for (const item of prep.ingredients) {
            if (!item.amount) continue;
            const nameAndUnit = JSON.stringify([item.name.trim().toLowerCase(), item.unit.trim().toLowerCase()]);
            const previous = group.ingredients.get(nameAndUnit);
            group.ingredients.set(nameAndUnit, {...item, amount: (previous?.amount ?? 0) + item.amount * portions});
        }
        groups.set(key, group);
    }
    const batches = [...groups].map(([id, group]) => ({id, name: group.name, portions: group.portions,
        dates: [...group.dates].sort(), ingredients: [...group.ingredients.values()]}));
    return { batches, ingredients, variantWarnings };
}
