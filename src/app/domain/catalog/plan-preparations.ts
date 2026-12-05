import type { Dish } from '../entities/dish';
import type { MealPlan } from '../entities/meal-plan';
import { adaptPilotCatalog } from '../entities/pilot-catalog';
import { PilotDish, ingredientsForPortions } from '../entities/pilot-week';
import { servingOptions } from './meal-variants';
import { PREPARATIONS, starterDishFor } from './starter-recipes';

export function plannedRecipeIds(plan: MealPlan) {
    return [...new Set(plan.assignments.flatMap(assignment => assignment.memberServings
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
    const add = (ids: readonly string[], portions: number) => {
        if (portions <= 0) return;
        for (const id of new Set(ids)) portionsByPrep.set(id, (portionsByPrep.get(id) ?? 0) + portions);
    };
    const variantWarnings: {date: string; name: string}[] = [];
    for (const { date, dishId, memberServings } of plan.assignments) {
        const dish = perId.get(dishId);
        if (!memberServings) {
            if (!dish) continue;
            add([...dish.common, ...dish.regular, ...(dish.sides ?? [])], regular);
            add([...dish.common, ...dish.regular], withoutSides);
            add([...dish.common, ...dish.simple], simple);
            continue;
        }
        const recipe = dishes.get(dishId);
        const available = new Set(recipe ? servingOptions(recipe).map(option => option.value) : []);
        let needsReview = false;
        for (const { mode, sideDishId } of memberServings) {
            if (mode === 'absent') continue;
            if (recipe && !available.has(mode)) needsReview = true;
            add([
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
    return { ...ingredientsForPortions([...PREPARATIONS, ...wholeDishes.preparations], portionsByPrep), variantWarnings };
}
