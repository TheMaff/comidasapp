import { foodIconUrl, recipeIcon } from '../../../../domain/catalog/recipe-icons';
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop'; // 👈 La magia de RxJS a Signals
import { switchMap, tap, catchError } from 'rxjs/operators';
import { BehaviorSubject, combineLatest, firstValueFrom, from, of } from 'rxjs';
import { operationError } from '../../../../application/services/operation-error';

// Tus importaciones de negocio
import { ListUserDishes } from '../../../../application/services/list-user-dishes.usecase';
import { AuthService } from '../../../../services/auth.service';
import { MaterialModule } from 'src/app/material.module';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Dish } from '../../../../domain/entities/dish';
import { EditRecipe } from '../../../../application/services/edit-recipe.usecase';
import { CookingNoteDialogComponent, type CookingNoteDraft } from '../../components/cooking-note-dialog.component';
import { SharedModule } from 'src/app/shared/shared.module';

@Component({
  standalone: true,
  imports: [
    CommonModule,
    MaterialModule,
    SharedModule,
    RouterModule,
    MatDialogModule
  ],
  selector: 'app-dishes-list', // A futuro: renombrar a app-dishes-list
  templateUrl: './dishes-list.component.html',
  styleUrls: ['./dishes-list.component.scss'],
})
export class DishesListComponent {
  // 1. Inyección de Dependencias moderna (sin constructor)
  private listDishesUC = inject(ListUserDishes);
  private auth = inject(AuthService);
  private edit = inject(EditRecipe);
  private dialog = inject(MatDialog);
  private currentUser = toSignal(this.auth.user$, {initialValue:null});
  readonly onlyCooked = signal(false);
  readonly savingRecipe = signal<string | null>(null);
  readonly status = signal('');
  readonly cookingError = signal('');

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

  readonly cooked = computed(() => this.data().filter(dish => !!dish.cookingRecord));
  readonly shown = computed(() => this.onlyCooked() ? this.cooked() : this.data());

  retry() { this.reload.next(this.reload.value + 1); }

  async markCooked(recipe: Dish) {
    await this.changeRecord(recipe,ownerId => this.edit.recordCooking(ownerId,recipe.id),'Receta guardada en Probadas.');
  }

  async openCookingNote(recipe: Dish) {
    const record = recipe.cookingRecord;
    if (!record || this.savingRecipe()) return;
    const result = await firstValueFrom(this.dialog.open<CookingNoteDialogComponent,
      {title:string; record:NonNullable<Dish['cookingRecord']>},CookingNoteDraft>(
      CookingNoteDialogComponent,{data:{title:recipe.name,record},width:'420px',maxWidth:'calc(100vw - 2rem)'},
    ).afterClosed());
    if (result) await this.changeRecord(recipe,ownerId =>
      this.edit.saveCookingNote(ownerId,recipe.id,result.note,result.weekSaver),'Nota actualizada.');
  }

  private async changeRecord(recipe: Dish, change: (ownerId:string) => Promise<void>, success: string) {
    const ownerId = this.currentUser()?.uid;
    if (!ownerId || recipe.ownerId !== ownerId || this.savingRecipe()) return;
    this.savingRecipe.set(recipe.id);
    this.status.set('');
    this.cookingError.set('');
    try {
      await change(ownerId);
      if (this.currentUser()?.uid !== ownerId) return;
      this.status.set(success);
      this.retry();
    } catch (error) {
      if (this.currentUser()?.uid === ownerId) this.cookingError.set(operationError(error,'guardar el registro de cocina'));
    } finally { this.savingRecipe.set(null); }
  }
}
