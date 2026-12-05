// src/app/application/services/generate-shopping-list.usecase.ts

import { Injectable, inject } from '@angular/core';
import { MealPlanRepository } from '../../domain/repositories/meal-plan.repository';
import { DishRepository } from '../../domain/repositories/dish.repository';
import { plannedRecipeIds, preparationsForPlan } from '../../domain/catalog/plan-preparations';
import { ShoppingList } from '../../domain/entities/shopping-list';
import { MEAL_PLAN_REPOSITORY, DISH_REPOSITORY } from '../../core/tokens';

@Injectable()
export class GenerateShoppingList {
    private planRepo = inject<MealPlanRepository>(MEAL_PLAN_REPOSITORY);
    private dishRepo = inject<DishRepository>(DISH_REPOSITORY);

    activeRange(ownerId:string) { return this.planRepo.findActivePlan(ownerId); }

    async execute(ownerId: string, startDate: string, endDate: string): Promise<ShoppingList> {
        // 1. Obtener el plan de comidas del rango
        const plan = await this.planRepo.getByRange(ownerId, startDate, endDate);

        if (!plan || plan.assignments.length === 0) {
            return new ShoppingList([]); // Lista vacía
        }

        // 2. Identificar qué platos únicos necesitamos
        // (Evitamos llamar a la BD 5 veces si comemos lo mismo 5 veces)
        const uniqueDishIds = plannedRecipeIds(plan);

        // 3. Traer los detalles de esos platos (para tener los ingredientes)
        // Nota: Esto podría optimizarse con un método 'getManyByIds' en el repositorio a futuro
        const dishesPromises = uniqueDishIds.map(id => this.dishRepo.getById(id));
        const dishes = (await Promise.all(dishesPromises)).filter(d => !!d); // Filtramos nulos

        // Mapa rápido para buscar plato por ID
        const dishesMap = new Map(dishes.map(d => [d!.id, d!]));

        const list = new ShoppingList();
    for (const id of uniqueDishIds) {
      const recipe = dishesMap.get(id);
      if (!recipe) list.omittedRecipes.add('Receta eliminada o no disponible');
      else if (!recipe.ingredients.length || recipe.ingredients.some(ingredient =>
        typeof ingredient?.name !== 'string' || !ingredient.name.trim() || typeof ingredient.unit !== 'string'
        || !ingredient.unit.trim() || !Number.isFinite(ingredient.amount) || ingredient.amount < 0
      )) list.omittedRecipes.add(recipe.name);
    }
    const { ingredients, variantWarnings } = preparationsForPlan(plan, dishesMap);
    for (const issue of variantWarnings) {
      list.omittedRecipes.add(issue.name + ' (' + issue.date + ': vuelve a elegir la variante en el calendario)');
    }
    for (const item of ingredients) list.addItem(item);
    return list;
  }
}
