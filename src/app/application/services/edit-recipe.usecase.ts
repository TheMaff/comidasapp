import { Injectable, inject } from '@angular/core';
import { DISH_REPOSITORY } from '../../core/tokens';
import { Dish } from '../../domain/entities/dish';
import type { CreateDishDTO } from '../../domain/dtos/create-dish.dto';

@Injectable()
export class EditRecipe {
    private readonly dishes = inject(DISH_REPOSITORY);
    async get(ownerId: string, id: string): Promise<Dish | null> {
        const recipe = await this.dishes.getById(id);
        return recipe?.ownerId === ownerId ? recipe : null;
    }
    async save(ownerId: string, id: string, fields: Pick<CreateDishDTO,'name'|'servings'|'ingredients'|'steps'|'iconId'>) {
        const recipe = await this.get(ownerId,id);
        if (!recipe) throw new Error('Receta no disponible.');
        await this.dishes.update(Dish.fromPrimitives({ ...recipe.toPrimitives(), ...fields }));
    }
}
