import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, from, of, startWith, Subject, switchMap } from 'rxjs';
import { ReadPlanner } from '../../../../application/services/read-planner.usecase';
import { addCalendarDays, calendarDayCount, localDay } from '../../../../domain/value-objects/calendar-day';
import { AssignPlannedDish } from '../../../../application/services/assign-planned-dish.usecase';
import { operationError } from '../../../../application/services/operation-error';
import { MealPlan, isHomeLunch } from '../../../../domain/entities/meal-plan';
import { foodIconUrl, recipeIcon } from '../../../../domain/catalog/recipe-icons';
import { describeServings } from '../../../../domain/catalog/meal-variants';
import { preparationsForPlan } from '../../../../domain/catalog/plan-preparations';
import { AuthService } from '../../../../services/auth.service';

interface TodayLunch {
  planId: string;
  start: string;
  days: number;
  date: string;
  name: string;
  image: string;
  atHome: boolean;
  eatingOut: boolean;
  steps: string[];
  variants: {label:string;count:number}[];
}
type Batch = ReturnType<typeof preparationsForPlan>['batches'][number];

interface DashboardState {
  status:'loading' | 'ready' | 'error';
  lunches:{date:string;name:string}[];
  recent:{id:string;name:string;servings:number}[];
  totalDays:number;
  today: TodayLunch | null;
  prep: Batch | null;
}
const blank = { lunches:[], recent:[], totalDays:0, today:null, prep:null };

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent {
  private auth = inject(AuthService);
  private planner = inject(ReadPlanner);
  private assign = inject(AssignPlannedDish);
  private refresh = new Subject<void>();
  private signedIn = toSignal(this.auth.user$, {initialValue:null});
  readonly savingToday = signal(false);
  readonly statusMessage = signal('');
  readonly updateError = signal('');
  readonly todayDate = localDay();
  readonly sunday = new Date(this.todayDate + 'T12:00:00Z').getUTCDay() === 0;

  async setEatingOut(lunch: TodayLunch, eatingOut: boolean) {
    const owner = this.signedIn();
    if (!owner || this.savingToday()) return;
    this.savingToday.set(true);
    this.statusMessage.set('');
    this.updateError.set('');
    try {
      await this.assign.setTodayEatingOut(owner.uid,lunch.planId,lunch.date,eatingOut);
      this.statusMessage.set(eatingOut ? 'Actualizamos tu calendario y la lista de Compras.' : 'El almuerzo volvió a tu plan.');
      this.refresh.next();
    } catch (error) {
      this.updateError.set(error instanceof RangeError ? error.message : operationError(error,'actualizar este almuerzo'));
    } finally {
      this.savingToday.set(false);
    }
  }

  readonly view = toSignal(combineLatest([this.auth.user$, this.refresh.pipe(startWith(undefined))]).pipe(switchMap(([user]) => user
    ? from(this.load(user.uid)).pipe(
        catchError(() => of<DashboardState>({status:'error', ...blank})),
        startWith<DashboardState>({status:'loading', ...blank}),
      )
    : of<DashboardState>({status:'ready', ...blank}),
  )), {initialValue: {status:'loading', ...blank} as DashboardState});

  readonly quickActions = [
    { icon: 'event', label: 'Planificar semana', link: '/planner' },
    { icon: 'restaurant_menu', label: 'Nueva receta', link: '/dishes/new' },
    { icon: 'shopping_cart', label: 'Ver lista', link: '/shopping-list' },
  ];
  readonly stats = computed(() => ({ plannedDays: this.view().lunches.length, totalDays: this.view().totalDays }));
  readonly recentDishes = computed(() => this.view().recent);
  readonly upcoming = computed(() => {
    const today = localDay();
    return this.view().lunches.filter(lunch => lunch.date >= today).slice(0, 3);
  });

  private async load(uid: string): Promise<DashboardState> {
    const {plan,dishes:recipes} = await this.planner.overview(uid);
    const recent = [...recipes].sort((a, b) => (b.toPrimitives().createdAt?.getTime() || 0)
      - (a.toPrimitives().createdAt?.getTime() || 0)).slice(0, 5);
    if (!plan) return {status:'ready', ...blank, recent};
    const recipesById = new Map(recipes.map(recipe => [recipe.id,recipe]));
    const assignments = plan.assignments;
    const lunches = assignments.filter(isHomeLunch)
      .sort((a,b) => a.date.localeCompare(b.date))
      .map(assignment => ({
        date: assignment.date, name: recipesById.get(assignment.dishId)?.name ?? 'Receta no disponible',
      }));
    const totalDays = calendarDayCount(plan.startDate,plan.endDate);
    const date = localDay();
    const assignedToday = assignments.find(assignment => assignment.date === date);
    const recipe = assignedToday ? recipesById.get(assignedToday.dishId) : null;
    const today: TodayLunch | null = assignedToday ? {
      planId:plan.id, start:plan.startDate, days:totalDays, date,
      name:recipe?.name ?? 'Receta no disponible',
      image:foodIconUrl(recipeIcon(recipe?.name,recipe?.iconId).id),
      atHome:isHomeLunch(assignedToday), eatingOut:!!assignedToday.eatingOut,
      steps:Array.isArray(recipe?.steps) ? recipe.steps.filter(step => typeof step === 'string') : [],
      variants:recipe && assignedToday.memberServings
        ? describeServings(recipe,assignedToday.memberServings,recipesById) : [],
    } : null;
    const end = addCalendarDays(date,6);
    const upcomingPlan = MealPlan.fromPrimitives({...plan.toPrimitives(),
      assignments:assignments.filter(assignment => assignment.date >= date && assignment.date <= end),
    });
    const batches = preparationsForPlan(upcomingPlan,recipesById).batches;
    const reuse = batches.filter(batch => batch.dates.length > 1)
      .sort((a,b) => b.dates.length - a.dates.length || a.dates[0].localeCompare(b.dates[0]));
    const prep = reuse[0] ?? batches.filter(batch => batch.dates.some(day => day > date))
      .sort((a,b) => a.dates[0].localeCompare(b.dates[0]))[0] ?? null;
    return {status:'ready', lunches, recent, totalDays, today, prep};
  }
}
