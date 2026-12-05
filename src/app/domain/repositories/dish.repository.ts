import { Dish } from '../entities/dish';
import { CreateDishDTO } from '../dtos/create-dish.dto';

export interface DishRepository {
    getById(id: string): Promise<Dish | null>;
    listByUser(userId: string): Promise<Dish[]>;
    addCatalogRecipe(ownerId: string, catalogId: string): Promise<boolean>;
    create(dishData: CreateDishDTO): Promise<void>;
    update(dish: Dish): Promise<void>;
    recordCooking(ownerId: string, id: string, day: string): Promise<void>;
    updateCookingNote(ownerId: string, id: string, note: string, weekSaver: boolean): Promise<void>;
    delete(id: string, ownerId: string): Promise<void>;
}
