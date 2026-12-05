import { foodIconUrl, recipeIcon } from '../../../../domain/catalog/recipe-icons';
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop'; // 👈 La magia de RxJS a Signals
import { switchMap, tap, catchError } from 'rxjs/operators';
import { BehaviorSubject, combineLatest, from, of } from 'rxjs';
import { operationError } from '../../../../application/services/operation-error';

// Tus importaciones de negocio
import { ListUserDishes } from '../../../../application/services/list-user-dishes.usecase';
import { AuthService } from '../../../../services/auth.service';
import { MaterialModule } from 'src/app/material.module';
import { SharedModule } from 'src/app/shared/shared.module';

@Component({
  standalone: true,
  imports: [
    CommonModule,
    MaterialModule,
    SharedModule,
    RouterModule
  ],
  selector: 'app-dishes-list', // A futuro: renombrar a app-dishes-list
  templateUrl: './dishes-list.component.html',
})
export class DishesListComponent {
  // 1. Inyección de Dependencias moderna (sin constructor)
  private listDishesUC = inject(ListUserDishes);
  private auth = inject(AuthService);

  iconFor(name: string, id: string | null) { return foodIconUrl(recipeIcon(name,id).id); }
  displayedColumns = ['name', 'servings', 'actions'];

  // 2. Estado Reactivo: Señal para el loading
  loading = signal<boolean>(true);

  private reload = new BehaviorSubject(0);
  error = signal('');

  data = toSignal(combineLatest([this.auth.user$, this.reload]).pipe(
    tap(() => { this.loading.set(true); this.error.set(''); }),
    switchMap(([user]) => user ? from(this.listDishesUC.execute(user.uid)).pipe(
      catchError(error => {
        this.error.set(operationError(error,'cargar tus recetas'));
        return of([]);
      })
    ) : of([])),
    tap(() => this.loading.set(false)),
  ), { initialValue: [] });

  retry() { this.reload.next(this.reload.value + 1); }
}
