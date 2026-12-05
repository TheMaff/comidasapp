import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { ReadPlanner } from 'src/app/application/services/read-planner.usecase';
import { AssignPlannedDish, MAX_PLAN_DAYS, ServingSelectionError } from 'src/app/application/services/assign-planned-dish.usecase';
import { operationError } from 'src/app/application/services/operation-error';
import { addCalendarDays, isCalendarDay } from 'src/app/domain/value-objects/calendar-day';
import { servingOptions } from 'src/app/domain/catalog/meal-variants';
import type { FamilyMember } from 'src/app/domain/entities/user-profile';
import type { MealPlan, MemberServing, ServingMode } from 'src/app/domain/entities/meal-plan';
import type { Dish } from 'src/app/domain/entities/dish';
import { AuthService } from 'src/app/services/auth.service';

import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-planner-day-detail',
  templateUrl: './planner-day-detail.component.html',
  styleUrls: ['./planner-day-detail.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatSelectModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule
  ]
})
export class PlannerDayDetailComponent implements OnInit {

  date!: string;
  start!: string;
  days!: number;

  plan: MealPlan | null = null;
  dishes: Dish[] = [];
  selectedDishId: string | null = null;

  members: FamilyMember[] = [];
  personal = false;
  eatingOut = false;
  selections: Record<string, MemberServing> = {};

  get options() {
    const recipe = this.dishes.find(dish => dish.id === this.selectedDishId);
    return recipe ? servingOptions(recipe) : [];
  }

  isModeAvailable(mode: ServingMode) {
    return this.options.some(option => option.value === mode);
  }

  get hasUnavailableVariants() {
    const modes = new Set(this.options.map(option => option.value));
    return this.personal && Object.values(this.selections).some(selection => !modes.has(selection.mode));
  }

  changeRecipe(dishId: string | null) {
    this.selectedDishId = dishId;
    this.setPersonal(this.personal);
  }

  setPersonal(enabled: boolean, existing: readonly MemberServing[] = []) {
    this.personal = enabled;
    this.selections = Object.fromEntries(this.members.map(member => [member.id,
      { ...(existing.find(selection => selection.memberId === member.id) ?? {memberId: member.id, mode: 'regular'}) }]));
  }

  changeMode(memberId: string, mode: ServingMode) {
    const selection = this.selections[memberId];
    selection.mode = mode;
    if (mode === 'absent') delete selection.sideDishId;
  }

  changeSide(memberId: string, sideDishId: string | null) {
    const selection = this.selections[memberId];
    if (sideDishId) selection.sideDishId = sideDishId;
    else delete selection.sideDishId;
  }

  loading = true;
  saving = false;

  error = '';
  private auth = inject(AuthService);
  private planner = inject(ReadPlanner);
  private assign = inject(AssignPlannedDish);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  async ngOnInit() {
    try {
      this.date = this.route.snapshot.paramMap.get('date') ?? '';
      this.start = this.route.snapshot.queryParamMap.get('start') ?? '';
      this.days = Number(this.route.snapshot.queryParamMap.get('days') ?? 7);
      if (!isCalendarDay(this.date) || !isCalendarDay(this.start) || !Number.isInteger(this.days)
          || this.days < 1 || this.days > MAX_PLAN_DAYS) throw new RangeError('Fecha no válida.');
      const user = await firstValueFrom(this.auth.user$.pipe(filter(Boolean)));
      const [{plan,dishes}, profile] = await Promise.all([
        this.planner.forRange(user.uid,this.start,addCalendarDays(this.start,this.days-1)),
        this.planner.household(user.uid),
      ]);
      if (!plan) {
        await this.router.navigate(['/planner/calendar'],{replaceUrl:true});
        return;
      }
      this.plan = plan;
      this.dishes = dishes;
      this.selectedDishId = plan.getDishIdForDate(this.date);
      this.members = profile?.members ?? [];
      const assignment = plan.assignments.find(assignment => assignment.date === this.date);
      this.eatingOut = !!assignment?.eatingOut;
      const saved = assignment?.memberServings;
      this.setPersonal(!!saved && this.members.length > 0, saved);
    } catch (error) {
      this.error = operationError(error,'cargar este día');
    } finally { this.loading = false; }
  }

  async save() {
    if (!this.plan || !this.selectedDishId || this.saving) return;
    this.saving = true;
    this.error = '';
    try {
      const user = await firstValueFrom(this.auth.user$.pipe(filter(Boolean)));
      await this.assign.execute(user.uid,this.start,this.plan.endDate,this.date,this.selectedDishId,false,
        this.personal ? Object.values(this.selections) : undefined);
      await this.router.navigate(['/planner/calendar'],{queryParams:{start:this.start,days:this.days}});
    } catch (error) {
      this.error = error instanceof ServingSelectionError ? error.message : operationError(error,'guardar el plato');
    } finally { this.saving = false; }
  }
}
