import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, from, of, startWith, switchMap } from 'rxjs';
import { DISH_REPOSITORY, MEAL_PLAN_REPOSITORY } from '../../../../core/tokens';
import { AuthService } from '../../../../services/auth.service';

type DashboardState =
  | {status: 'loading' | 'empty' | 'error'}
  | {status: 'ready'; lunches: {date:string;name:string}[]; start:string; days:number};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent {
  private auth = inject(AuthService);
  private plans = inject(MEAL_PLAN_REPOSITORY);
  private dishes = inject(DISH_REPOSITORY);

  readonly view = toSignal(this.auth.user$.pipe(switchMap(user => user
    ? from(this.load(user.uid)).pipe(
        catchError(() => of<DashboardState>({status:'error'})),
        startWith<DashboardState>({status:'loading'}),
      )
    : of<DashboardState>({status:'empty'}),
  )), {initialValue: {status:'loading'} as DashboardState});

  private async load(uid: string): Promise<DashboardState> {
    const plan = await this.plans.findActivePlan(uid);
    if (!plan) return {status:'empty'};
    const recipes = plan.assignments.length ? await this.dishes.listByUser(uid) : [];
    const names = new Map(recipes.map(recipe => [recipe.id, recipe.name]));
    const lunches = plan.assignments.sort((a,b) => a.date.localeCompare(b.date)).map(a => ({
      date: a.date, name: names.get(a.dishId) ?? 'Receta no disponible',
    }));
    const days = Math.round((Date.parse(plan.endDate) - Date.parse(plan.startDate)) / 86400000) + 1;
    return {status:'ready', lunches, start:plan.startDate, days};
  }
}
