import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { catchError, from, of, startWith, switchMap } from 'rxjs';
import { DISH_REPOSITORY, MEAL_PLAN_REPOSITORY } from '../../../../core/tokens';
import { AuthService } from '../../../../services/auth.service';

interface DashboardState {
  status:'loading' | 'ready' | 'error';
  lunches:{date:string;name:string}[];
  recent:{id:string;name:string;servings:number}[];
  totalDays:number;
}
const blank = { lunches:[], recent:[], totalDays:0 };

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent {
  private auth = inject(AuthService);
  private plans = inject(MEAL_PLAN_REPOSITORY);
  private dishes = inject(DISH_REPOSITORY);

  readonly view = toSignal(this.auth.user$.pipe(switchMap(user => user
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
    const today = new Date().toLocaleDateString('sv-SE');
    return this.view().lunches.filter(lunch => lunch.date >= today).slice(0, 3);
  });

  private async load(uid: string): Promise<DashboardState> {
    const [plan, recipes] = await Promise.all([this.plans.findActivePlan(uid), this.dishes.listByUser(uid)]);
    const recent = [...recipes].sort((a, b) => (b.toPrimitives().createdAt?.getTime() || 0)
      - (a.toPrimitives().createdAt?.getTime() || 0)).slice(0, 5);
    if (!plan) return {status:'ready', ...blank, recent};
    const names = new Map(recipes.map(recipe => [recipe.id, recipe.name]));
    const lunches = plan.assignments.sort((a,b) => a.date.localeCompare(b.date)).map(a => ({
      date: a.date, name: names.get(a.dishId) ?? 'Receta no disponible',
    }));
    const totalDays = Math.round((Date.parse(plan.endDate) - Date.parse(plan.startDate)) / 86400000) + 1;
    return {status:'ready', lunches, recent, totalDays};
  }
}
