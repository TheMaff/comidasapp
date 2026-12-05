import { catalogRecipeForOwner } from '../../../domain/catalog/public-catalog';
// src/app/infrastructure/firebase/repositories/dish.firebase.repository.ts

import { inject } from '@angular/core';
import { Firestore, doc, getDoc, collection, query, where, getDocs, setDoc, runTransaction, Timestamp } from '@angular/fire/firestore';
import { DishRepository } from '../../../domain/repositories/dish.repository';
import { CookingRecord, Dish, DishProps } from '../../../domain/entities/dish'; // 👈 Importamos la Clase Dish
import { CreateDishDTO } from '../../../domain/dtos/create-dish.dto';

export class DishFirebaseRepository implements DishRepository {
    private fs = inject(Firestore);

    private hydrate(id: string, data: Omit<DishProps, 'id' | 'createdAt'> & { createdAt?: unknown }): Dish {
        const raw = data.createdAt;
        const date = raw instanceof Timestamp ? raw.toDate()
            : raw instanceof Date ? raw : typeof raw === 'string' ? new Date(raw) : undefined;
        const createdAt = date && Number.isFinite(date.getTime()) ? date : undefined;
        return Dish.fromPrimitives({ ...data, id, createdAt });
    }

    async getById(id: string): Promise<Dish | null> { // 👈 Prometemos devolver la Clase Dish
        const snap = await getDoc(doc(this.fs, `dishes/${id}`));
        if (!snap.exists()) return null;

        const data = snap.data() as Omit<DishProps, 'id'>;

        return this.hydrate(snap.id, data);
    }

    async listByUser(userId: string): Promise<Dish[]> {
        // ⚠️ CORRECCIÓN: Asegúrate de que la colección sea 'dishes' (antes tenías 'recipes')
        const q = query(collection(this.fs, 'dishes'), where('ownerId', '==', userId));
        const res = await getDocs(q);

        return res.docs.map(d => this.hydrate(d.id, d.data() as Omit<DishProps, 'id'>));
    }

    async addCatalogRecipe(ownerId: string, catalogId: string): Promise<boolean> {
        const recipe = catalogRecipeForOwner(ownerId, catalogId);
        if (!recipe) throw new Error('No se encontró la receta en el catálogo.');
        if ((await this.listByUser(ownerId)).some(dish => dish.id === recipe.id)) return false;
        const now = new Date().toISOString();
        await setDoc(doc(this.fs, 'dishes', recipe.id), { ...recipe, createdAt:now, updatedAt:now });
        return true;
    }

    // ℹ️ Nota: create recibe DTO (sin ID) según definimos antes
    async create(dishData: CreateDishDTO): Promise<void> {
        // Generamos el ID aquí (Infraestructura)
        const newId = doc(collection(this.fs, 'dishes')).id;

        // Guardamos el objeto plano (Firestore no guarda Clases)
        await setDoc(doc(this.fs, `dishes/${newId}`), {
            ...dishData,
            id: newId, // Añadimos el ID generado
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        });
    }

    // ℹ️ Nota: update recibe la Entidad Rica Dish
    async update(dish: Dish): Promise<void> {
        // 🚨 Usamos .toPrimitives() para guardar JSON limpio en Firebase
        // Si intentas guardar 'dish' directo, Firebase fallará al intentar serializar los métodos.
        const plainData = dish.toPrimitives();

        // Removemos el ID del payload para no duplicarlo dentro del documento si no quieres
        // The cooking log is updated independently so recipe edits cannot overwrite it.
        const { id, cookingRecord, ...rest } = plainData;

        await setDoc(doc(this.fs, `dishes/${id}`), {
            ...rest,
            updatedAt: new Date().toISOString()
        }, { merge: true });
    }

    private async changeCookingRecord(ownerId: string, id: string, change: (dish: Dish) => CookingRecord): Promise<void> {
        const ref = doc(this.fs, 'dishes', id);
        await runTransaction(this.fs, async tx => {
            const current = (await tx.get(ref)).data() as Omit<DishProps,'id'> | undefined;
            if (!current || current.ownerId !== ownerId) throw new Error('Receta no disponible.');
            const next = change(this.hydrate(id,current));
            if (next.firstCookedOn !== current.cookingRecord?.firstCookedOn
                || next.note !== current.cookingRecord?.note || next.weekSaver !== current.cookingRecord?.weekSaver) {
                tx.update(ref,{cookingRecord:next});
            }
        });
    }

    recordCooking(ownerId: string, id: string, day: string) {
        return this.changeCookingRecord(ownerId,id,dish => dish.markCooked(day));
    }

    updateCookingNote(ownerId: string, id: string, note: string, weekSaver: boolean) {
        return this.changeCookingRecord(ownerId,id,dish => dish.withCookingNote(note,weekSaver));
    }

    async delete(id: string, ownerId: string): Promise<void> {
        const ref = doc(this.fs, 'dishes', id);
        await runTransaction(this.fs, async tx => {
            const dish = await tx.get(ref);
            if (!dish.exists() || dish.data()['ownerId'] !== ownerId) throw new Error('Receta no disponible.');
            tx.delete(ref);
        });
    }
}
