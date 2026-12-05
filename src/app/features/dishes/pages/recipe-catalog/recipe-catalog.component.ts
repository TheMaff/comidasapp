import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { ManageCatalog } from '../../../../application/services/manage-catalog.usecase';
import { operationError } from '../../../../application/services/operation-error';
import { AuthService } from '../../../../services/auth.service';

@Component({
    standalone:true,
    imports:[FormsModule, RouterLink],
    templateUrl:'./recipe-catalog.component.html',
})
export class RecipeCatalogComponent {
    private catalog = inject(ManageCatalog);
    private user = toSignal(inject(AuthService).user$, {initialValue:null});
    private recipes = this.catalog.list();
    readonly search = signal('');
    readonly processing = signal<string | null>(null);
    readonly added = signal<Set<string>>(new Set());
    readonly feedback = signal('');
    readonly error = signal('');
    readonly visible = computed(() => {
        const query = this.normalize(this.search());
        return this.recipes.filter(recipe => this.normalize(
            [recipe.name, ...recipe.ingredients.map(item => item.name)].join(' ')).includes(query));
    });
    private normalize(value:string) {
        return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
    }
    async add(id:string) {
        const user = this.user();
        if (!user || this.processing()) return;
        this.processing.set(id); this.feedback.set(''); this.error.set('');
        try {
            const added = await this.catalog.add(user.uid,id);
            if (this.user()?.uid !== user.uid) return;
            this.added.update(list => new Set([...list,id]));
            this.feedback.set(added ? 'Receta agregada a Mis recetas.' : 'Esta receta ya está en Mis recetas.');
        } catch (error) {
            this.error.set(operationError(error,'agregar esta receta'));
        } finally { this.processing.set(null); }
    }
}
