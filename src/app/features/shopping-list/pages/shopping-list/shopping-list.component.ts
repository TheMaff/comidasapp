import { addCalendarDays, calendarDayCount, localDay, isCalendarDay } from 'src/app/domain/value-objects/calendar-day';
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { switchMap, tap, filter, catchError } from 'rxjs/operators';
import { combineLatest, from, of } from 'rxjs';

// Material
import { MatCardModule } from '@angular/material/card';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

// Dominio
import { operationError } from 'src/app/application/services/operation-error';
import { GenerateShoppingList } from 'src/app/application/services/generate-shopping-list.usecase';
import { AuthService } from 'src/app/services/auth.service';
import { ShoppingList } from 'src/app/domain/entities/shopping-list';
import { FormsModule } from '@angular/forms';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
    selector: 'app-shopping-list',
    standalone: true,
    imports: [
        CommonModule,
        RouterModule,
        FormsModule,
        MatCardModule,
        MatListModule,
        MatIconModule,
        MatButtonModule,
        MatCheckboxModule,
        MatSnackBarModule,
        MatTooltipModule
    ],
    templateUrl: './shopping-list.component.html',
    styles: [`
    .strikethrough { text-decoration: line-through; color: gray; }
  `]
})
export class ShoppingListComponent {
    private generateList = inject(GenerateShoppingList);
    private auth = inject(AuthService);
    private route = inject(ActivatedRoute);
    private router = inject(Router);
    private snackBar = inject(MatSnackBar);

    loading = signal(true);
    error = signal('');

    // --- Flujo Reactivo ---
    private dataStream$ = combineLatest([
        this.auth.user$.pipe(filter(u => !!u)),
        this.route.queryParams
    ]).pipe(
        tap(() => { this.loading.set(true); this.error.set(''); }),
        switchMap(([user, params]) => from(this.load(user!.uid,params['start'],params['days'])).pipe(
            catchError(error => { this.error.set(operationError(error,'cargar la lista')); return of(null); })
        )),
        tap(() => this.loading.set(false))
    );

    private async load(uid:string, date?:string, span?:string) {
        const active = !date || !span ? await this.generateList.activeRange(uid) : null;
        const start = active?.startDate || date || localDay();
        const days = active ? calendarDayCount(start,active.endDate) : Number(span || 7);
        if (!isCalendarDay(start) || !Number.isInteger(days) || days <= 0 || days > 90) throw Error('Rango inválido.');
        const list = await this.generateList.execute(uid,start,addCalendarDays(start,days-1));
        return { list, start, days };
    }

    // Signal principal con los datos
    viewData = toSignal(this.dataStream$, { initialValue: null });
    omissions = computed(() => [...(this.viewData()?.list.omittedRecipes ?? [])].join(', '));

    // --- Acciones UI ---

    /**
     * Copia la lista al portapapeles en formato texto
     */
    copyToClipboard(list: ShoppingList) {
        const warning = list.omittedRecipes.size
            ? 'Lista parcial. Faltan ingredientes de: ' + [...list.omittedRecipes].join('; ') + '\n\n'
            : '';
        const text = warning + list.items
            .map(i => `- [ ] ${i.amount} ${i.unit} ${i.name}`)
            .join('\n');

        navigator.clipboard.writeText(text).then(() => {
            this.snackBar.open('Lista copiada al portapapeles 📋', 'OK', { duration: 3000 });
        });
    }

    /**
     * Navegación rápida para cambiar de semana (Opcional, reutiliza lógica del planner)
     */
    changeWeek(offset: number) {
        const currentData = this.viewData();
        if (!currentData) return;

        const newStart = addCalendarDays(currentData.start,offset*7);

        this.router.navigate([], {
            queryParams: { start: newStart, days: currentData.days }
        });
    }
}