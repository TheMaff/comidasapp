import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop'; // 👈 La magia de RxJS a Signals
import { switchMap, tap, catchError } from 'rxjs/operators';
import { BehaviorSubject, combineLatest, from, of } from 'rxjs';
import { DISH_REPOSITORY } from '../../../../core/tokens';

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

  displayedColumns = ['name', 'servings', 'actions'];

  // 2. Estado Reactivo: Señal para el loading
  loading = signal<boolean>(true);

  private repo = inject(DISH_REPOSITORY);
  private reload = new BehaviorSubject(0);
  private user = toSignal(this.auth.user$, { initialValue: null });
  importing = signal(false);
  error = signal('');
  notice = signal('');

  data = toSignal(combineLatest([this.auth.user$, this.reload]).pipe(
    tap(() => { this.loading.set(true); this.error.set(''); }),
    switchMap(([user]) => user ? from(this.listDishesUC.execute(user.uid)).pipe(
      catchError(() => {
        this.error.set('No se pudieron cargar tus recetas. Vuelve a intentarlo.');
        return of([]);
      })
    ) : of([])),
    tap(() => this.loading.set(false)),
  ), { initialValue: [] });

  async importStarter() {
    const user = this.user();
    if (!user || this.importing()) return;
    this.importing.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const added = await this.repo.addStarterRecipes(user.uid);
      if (this.user()?.uid === user.uid) {
        this.notice.set(added ? 'Agregué ' + added + ' recetas a tu recetario.' : 'Las recetas base ya están en tu recetario.');
        this.reload.next(this.reload.value + 1);
      }
    } catch {
      this.error.set('No se pudieron agregar las recetas. Revisa la conexión y tus permisos.');
    } finally {
      this.importing.set(false);
    }
  }
}
