import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { planPilot } from '../../../domain/entities/pilot-week';
import { DISHES, PREPARATIONS } from './pilot-recipes';

@Component({
    standalone: true,
    imports: [FormsModule, RouterLink],
    templateUrl: './pilot-week.component.html',
})
export class PilotWeekComponent {
    readonly dishes = DISHES;
    readonly days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    readonly included = signal(new Set(DISHES.map(dish => dish.id)));
    readonly regular = signal(2);
    readonly withoutSides = signal(1);
    readonly simple = signal(1);
    readonly limit = signal(5);
    readonly plan = computed(() => planPilot(
        this.dishes.filter(dish => this.included().has(dish.id)),
        PREPARATIONS, this.regular(), this.simple(), this.limit(), this.withoutSides(),
    ));
    readonly names = new Map(PREPARATIONS.map(item => [item.id, item.name]));

    setPortions(target: 'regular' | 'simple' | 'withoutSides', value: number | null) {
        this[target].set(Number.isFinite(value) ? Math.min(20, Math.max(0, Math.floor(value!))) : 0);
    }

    setEnabled(id: string, enabled: boolean) {
        this.included.update(previous => {
            const next = new Set(previous);
            if (enabled) next.add(id);
            else next.delete(id);
            return next;
        });
    }

    describe(ids: readonly string[]) {
        return ids.map(id => this.names.get(id)).join(' + ');
    }

    amount(value: number) {
        return value.toLocaleString('es-CL', { maximumFractionDigits: 1 });
    }
}
