import { FOOD_ICONS, foodIconUrl, recipeIcon, knownFoodIcon, type FoodIconId } from '../../../../domain/catalog/recipe-icons';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';

// Material & UI
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { ManageCatalog } from '../../../../application/services/manage-catalog.usecase';
import { operationError } from '../../../../application/services/operation-error';
import { ConfirmActionComponent } from '../../../../shared/confirm-action/confirm-action.component';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

// Dominio
import { EditRecipe } from '../../../../application/services/edit-recipe.usecase';
import type { Dish } from '../../../../domain/entities/dish';
import type { Ingredient } from '../../../../domain/value-objects/ingredient';
import { CreateDish } from '../../../../application/services/create-dishes.usecase';
import { AuthService } from '../../../../services/auth.service';

@Component({
  selector: 'app-dish-create',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatSnackBarModule
  ],
  templateUrl: './dishes-create.component.html',
  styleUrls: ['./dishes-create.component.scss'],
})
export class DishCreateComponent implements OnInit {
  private fb = inject(FormBuilder);
  private createDish = inject(CreateDish);
  private edit = inject(EditRecipe);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private manage = inject(ManageCatalog);
  private snackBar = inject(MatSnackBar);

  readonly dishId = this.route.snapshot.paramMap.get('dishId');
  private editing: Dish | null = null;
  loading = signal(!!this.dishId);
  error = signal('');
  saving = signal(false);
  removing = signal(false);
  removeError = signal('');
  showPreparations = signal(false);
  showIconPicker = signal(false);
  readonly foodIcons = FOOD_ICONS;
  readonly iconUrl = foodIconUrl;
  get chosenIcon() { return this.form.controls.iconId.value; }
  get shownIcon() { return recipeIcon(this.form.controls.name.value,this.chosenIcon); }
  chooseIcon(id: FoodIconId | null) { this.form.controls.iconId.setValue(id); }

  form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    servings: [4, [Validators.required, Validators.min(1)]],
    iconId: this.fb.control<FoodIconId | null>(null),
    // Ingredientes (FormArray)
    ingredients: this.fb.array([this.newIngredient()]),
    // Pasos (FormArray)
    steps: this.fb.array([this.fb.nonNullable.control('', Validators.required)])
  });

  get ingredients() { return this.form.controls.ingredients; }
  get steps() { return this.form.controls.steps; }

  async ngOnInit() {
    if (!this.dishId) return;
    try {
      const user = await firstValueFrom(this.auth.user$.pipe(filter(Boolean)));
      const dish = await this.edit.get(user.uid,this.dishId);
      if (!dish || dish.ownerId !== user.uid) {
        this.error.set('No se encontró esta receta en tu cuenta.');
        return;
      }
      this.editing = dish;
      this.form.patchValue({ name: dish.name, servings: dish.servings, iconId:knownFoodIcon(dish.iconId) });
      this.ingredients.clear();
      for (const item of dish.ingredients) this.ingredients.push(this.newIngredient(item));
      this.showPreparations.set(dish.ingredients.some(item => typeof item?.preparation === 'string' && !!item.preparation.trim()));
      this.steps.clear();
      for (const step of dish.steps ?? []) this.steps.push(this.fb.nonNullable.control(step, Validators.required));
    } catch {
      this.error.set('No se pudo cargar esta receta.');
    } finally {
      this.loading.set(false);
    }
  }

  newIngredient(item?: Ingredient) {
    return this.fb.nonNullable.group({
      name: [item?.name ?? '', Validators.required],
      amount: [item?.amount ?? 1, [Validators.required, Validators.min(0)]],
      unit: [item?.unit ?? 'unit', Validators.required],
      preparation: [typeof item?.preparation === 'string' ? item.preparation : '', Validators.maxLength(64)]
    });
  }

  addIngredient() {
    this.ingredients.push(this.newIngredient());
  }

  removeIngredient(index: number) {
    this.ingredients.removeAt(index);
  }

  addStep() {
    this.steps.push(this.fb.nonNullable.control('', Validators.required));
  }

  removeStep(index: number) {
    this.steps.removeAt(index);
  }

  async remove() {
    if (!this.editing || this.removing() || this.saving()) return;
    const recipe = this.editing;
    const confirmed = await firstValueFrom(this.dialog.open(ConfirmActionComponent, {
      data:{title:'Eliminar receta', detail:'Se eliminará de Mis recetas. Si está en algún calendario, sus ingredientes se quitarán de la lista de compras.', action:'Eliminar receta'},
      autoFocus:'first-tabbable',
    }).afterClosed());
    if (!confirmed) return;
    this.removing.set(true);
    this.removeError.set('');
    try {
      const user = await firstValueFrom(this.auth.user$.pipe(filter(Boolean)));
      if (user.uid !== recipe.ownerId) throw new Error('Receta no disponible.');
      await this.manage.remove(user.uid,recipe.id);
      await this.router.navigateByUrl('/dishes');
    } catch (error) {
      this.removeError.set(operationError(error,'eliminar esta receta'));
    } finally {
      this.removing.set(false);
    }
  }

  async save() {
    if (this.form.invalid || this.loading() || this.saving() || (this.dishId && !this.editing)) return;

    this.saving.set(true);
    try {
      const user = await firstValueFrom(this.auth.user$.pipe(filter(Boolean)));
      const fields = this.form.getRawValue();
      const data = {
        ownerId: user.uid, name: fields.name!, servings: fields.servings!, iconId:knownFoodIcon(fields.iconId),
        ingredients: fields.ingredients.map(({preparation, ...item}) => {
          const label = preparation.trim().replace(/\s+/g, ' ');
          return label ? {...item, preparation: label} : item;
        }), steps: fields.steps,
      };
      if (this.editing) {
        if (this.editing.ownerId !== user.uid) throw new Error('La receta pertenece a otra cuenta.');
        await this.edit.save(user.uid,this.editing.id,data);
      } else {
        await this.createDish.execute(data);
      }
      this.snackBar.open(this.editing ? 'Receta actualizada.' : '¡Plato creado con éxito!', 'OK', {duration:3000});
      this.router.navigateByUrl('/dishes');
    } catch (e) {
      console.error(e);
      this.snackBar.open('Error al guardar el plato', 'Cerrar');
    } finally {
      this.saving.set(false);
    }
  }
}