import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ListUserDishes } from '../../../application/services/list-user-dishes.usecase';
import { Dish } from '../../../domain/entities/dish';
import { adaptPilotCatalog, QuantityBasis } from '../../../domain/entities/pilot-catalog';
import { planPilot } from '../../../domain/entities/pilot-week';
import { AuthService } from '../../../services/auth.service';
import { DISHES, PREPARATIONS } from './pilot-recipes';

type CatalogState =
    | { uid: string; status: 'loading' | 'error' }
    | { uid: string; status: 'ready'; recipes: Dish[] };

@Component({
    standalone: true,
    imports: [FormsModule, RouterLink],
    templateUrl: './pilot-week.component.html',
})
export class PilotWeekComponent {
    private readonly listUserDishes = inject(ListUserDishes);
    private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
    private readonly catalog = signal<CatalogState | null>(null);
    private readonly reload = signal(0);
    private readonly excluded = signal(new Set<string>());

    readonly source = signal<'catalog' | 'example'>('catalog');
    readonly basis = signal<QuantityBasis>('per-serving');
    readonly days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    readonly regular = signal(2);
    readonly withoutSides = signal(1);
    readonly simple = signal(1);
    readonly household = signal(4);
    readonly limit = signal(5);
    readonly total = computed(() => this.source() === 'catalog'
        ? this.household() : this.regular() + this.withoutSides() + this.simple());
    readonly state = computed(() => {
        const catalog = this.catalog();
        return catalog && catalog.uid === this.user()?.uid ? catalog : null;
    });
    private readonly active = computed(() => {
        if (this.source() === 'example') return { dishes: DISHES, preparations: PREPARATIONS, excluded: [] };
        const state = this.state();
        return adaptPilotCatalog(state?.status === 'ready' ? state.recipes : [], this.basis());
    });
    readonly dishes = computed(() => this.active().dishes);
    readonly invalid = computed(() => this.active().excluded);
    private readonly names = computed(() => new Map(this.active().preparations.map(item => [item.id, item.name])));
    readonly plan = computed(() => planPilot(
        this.dishes().filter(dish => this.isEnabled(dish.id)),
        this.active().preparations,
        this.source() === 'catalog' ? this.household() : this.regular(),
        this.source() === 'example' ? this.simple() : 0,
        this.limit(),
        this.source() === 'example' ? this.withoutSides() : 0,
    ));

    constructor() {
        effect(onCleanup => {
            const uid = this.user()?.uid;
            const attempt = this.reload();
            if (this.source() !== 'catalog' || !uid) return;

            // No mezclar recetas de cuentas distintas, incluso si una consulta anterior termina tarde.
            let cancelled = false;
            onCleanup(() => { cancelled = true; });
            this.catalog.set({ uid, status: 'loading' });
            void this.listUserDishes.execute(uid).then(
                recipes => {
                    if (!cancelled && this.user()?.uid === uid && this.reload() === attempt) {
                        this.catalog.set({ uid, status: 'ready', recipes });
                    }
                },
                () => {
                    if (!cancelled && this.user()?.uid === uid && this.reload() === attempt) {
                        this.catalog.set({ uid, status: 'error' });
                    }
                },
            );
        }, { allowSignalWrites: true });
    }

    retry() {
        this.reload.update(attempt => attempt + 1);
    }

    setPortions(target: 'regular' | 'simple' | 'withoutSides' | 'household', value: number | null) {
        this[target].set(Number.isFinite(value) ? Math.min(20, Math.max(0, Math.floor(value!))) : 0);
    }

    private selectionKey(id: string) {
        return this.source() === 'catalog' ? (this.user()?.uid ?? '') + ':' + id : 'example:' + id;
    }

    isEnabled(id: string) {
        return !this.excluded().has(this.selectionKey(id));
    }

    setEnabled(id: string, enabled: boolean) {
        const key = this.selectionKey(id);
        this.excluded.update(previous => {
            const next = new Set(previous);
            if (enabled) next.delete(key);
            else next.add(key);
            return next;
        });
    }

    describe(ids: readonly string[]) {
        return ids.map(id => this.names().get(id)).join(' + ');
    }

    amount(value: number) {
        return value.toLocaleString('es-CL', { maximumFractionDigits: 2 });
    }
}
