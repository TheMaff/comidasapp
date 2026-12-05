import { Injectable, inject } from '@angular/core';
import { DISH_REPOSITORY } from '../../core/tokens';
import { publicCatalog } from '../../domain/catalog/public-catalog';

@Injectable()
export class ManageCatalog {
    private readonly dishes = inject(DISH_REPOSITORY);
    list() { return publicCatalog(); }
    add(ownerId:string, catalogId:string) { return this.dishes.addCatalogRecipe(ownerId, catalogId); }
    remove(ownerId:string, id:string) { return this.dishes.delete(id, ownerId); }
}
