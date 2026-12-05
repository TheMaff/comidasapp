import type { Dish } from '../entities/dish';
import type { MealPlan } from '../entities/meal-plan';
import { adaptPilotCatalog } from '../entities/pilot-catalog';
import { PilotDish, summarizePreparations } from '../entities/pilot-week';
import { PREPARATIONS, starterDishFor } from './starter-recipes';

export function preparationsForPlan(plan: MealPlan, dishes: ReadonlyMap<string, Dish>) {
    const wholeDishes = adaptPilotCatalog([...dishes.values()], 'per-serving');
    const wholeById = new Map(wholeDishes.dishes.map(dish => [dish.id, dish]));
    const perId = new Map<string, PilotDish>();
    for (const dish of dishes.values()) {
        const variant = starterDishFor(dish) || wholeById.get('catalog:' + dish.id);
        if (variant) perId.set(dish.id, variant);
    }
    const lunches = plan.assignments.flatMap(({dishId}) => {
        const dish = perId.get(dishId);
        return dish ? [dish] : [];
    });
    const { regular, withoutSides, simple } = plan.portions;
    return summarizePreparations(lunches, [...PREPARATIONS, ...wholeDishes.preparations], regular, simple, withoutSides);
}
