import { Component, inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { combineLatest, firstValueFrom, from, of } from 'rxjs';
import { switchMap, tap, filter, catchError, map } from 'rxjs/operators';

import { ReadPlanner } from 'src/app/application/services/read-planner.usecase';
import { AssignPlannedDish, MAX_PLAN_DAYS, ServingSelectionError } from 'src/app/application/services/assign-planned-dish.usecase';
import { addCalendarDays, calendarDayCount, calendarMonthEnd, calendarMonths, isCalendarDay, localDay } from 'src/app/domain/value-objects/calendar-day';

import { AuthService } from 'src/app/services/auth.service';
import { NO_LUNCH, servingOptions } from 'src/app/domain/catalog/meal-variants';
import { preparationsForPlan } from 'src/app/domain/catalog/plan-preparations';
import { ConfirmActionComponent } from 'src/app/shared/confirm-action/confirm-action.component';
import { DeleteMealPlan } from 'src/app/application/services/delete-meal-plan.usecase';
import { operationError } from 'src/app/application/services/operation-error';
import { Dish } from 'src/app/domain/entities/dish';
import { MealPlan } from 'src/app/domain/entities/meal-plan';

// UI Modules
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import { DishSelectorDialogComponent } from '../../components/dish-selector-dialog/dish-selector-dialog.component';
import { DayCardComponent } from '../../components/day-card/day-card.component';

@Component({
  selector: 'app-planner-calendar',
  templateUrl: './planner-calendar.component.html',
  styleUrls: ['./planner-calendar.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatDialogModule,
    DayCardComponent
  ]
})
export class PlannerCalendarComponent {
  // Inyecciones
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);
  private planner = inject(ReadPlanner);
  private assign = inject(AssignPlannedDish);
  private dialog = inject(MatDialog);
  private removePlan = inject(DeleteMealPlan);
  private currentUser = toSignal(this.auth.user$, { initialValue: null });
  private extraMonth = signal<{start:string;end:string} | null>(null);

  readonly mobile = toSignal(inject(BreakpointObserver).observe('(max-width: 767.98px)').pipe(
    map(result => result.matches),
  ), {initialValue:false});
  readonly mobileMonth = signal(false);
  private readonly mobilePosition = signal<{start:string; week:number} | null>(null);
  readonly mobileWeek = computed(() => {
    const data = this.viewData();
    if (!data?.plan) return null;
    const last = Math.floor((data.currentParams.days - 1) / 7);
    const today = localDay();
    const defaultWeek = today <= data.planStartStr ? 0 : today > data.planEndStr ? last
      : Math.floor((calendarDayCount(data.planStartStr,today) - 1) / 7);
    const selection = this.mobilePosition();
    const index = selection?.start === data.planStartStr ? Math.min(last, selection.week) : defaultWeek;
    const first = addCalendarDays(data.planStartStr,index * 7);
    const length = Math.min(7,data.currentParams.days - index * 7);
    const dates = Array.from({length},(_,i) => addCalendarDays(first,i));
    const assignments = new Map(data.plan.assignments.map(item => [item.date,item]));
    const days = dates.map(date => {
      const assignment = assignments.get(date);
      const dish = assignment ? data.dishesMap.get(assignment.dishId) : undefined;
      const servings = assignment?.memberServings;
      const counts = new Map<string,number>();
      if (servings && dish) {
        const options = new Map(servingOptions(dish).map(option => [option.value,option.label]));
        for (const serving of servings) {
          if (serving.mode === 'absent') continue;
          const side = serving.sideDishId ? data.dishesMap.get(serving.sideDishId)?.name ?? 'Acompañamiento no disponible' : '';
          const label = (options.get(serving.mode) ?? 'Revisar variante') + (side ? ' + ' + side : '');
          counts.set(label,(counts.get(label) ?? 0) + 1);
        }
      }
      const portions = [...counts].map(([label,count]) => count + ' ' + label).join(' · ');
      const name = this.getDishName(date,data.plan,data.dishesMap);
      return {date,name:name === '—' ? 'Sin almuerzo planificado' : name,
        portions, today:date === today, past:date < today};
    });
    return {index,last,days,first,end:dates[dates.length - 1]};
  });

  moveMobileWeek(offset: number) {
    const week = this.mobileWeek();
    const plan = this.viewData();
    if (week && plan) this.mobilePosition.set({start:plan.planStartStr,
      week:Math.max(0,Math.min(week.last,week.index + offset))});
  }

  loading = signal(true);
  deleting = signal(false);
  errorMessage = signal('');

  private data = toSignal(combineLatest([
    this.auth.user$.pipe(filter(Boolean)), this.route.queryParams,
  ]).pipe(
    tap(() => { this.loading.set(true); this.errorMessage.set(''); }),
    switchMap(([user, params]) => from(this.load(user.uid,params['start'],params['days'])).pipe(
      catchError(error => { this.errorMessage.set(operationError(error,'cargar el calendario')); return of(null); }),
    )),
    tap(() => this.loading.set(false)),
  ), {initialValue:null});

  readonly viewData = computed(() => {
    const data = this.data();
    if (!data) return null;
    const baseEnd = calendarMonthEnd(data.planEndStr);
    const nextEnd = calendarMonthEnd(data.planStartStr,1);
    const monthLimit = baseEnd > nextEnd ? baseEnd : nextEnd;
    const extra = this.extraMonth();
    const shown = extra?.start === data.planStartStr ? extra.end : baseEnd;
    const visualEnd = shown < baseEnd ? baseEnd : shown > monthLimit ? monthLimit : shown;
    return {...data, visualEnd, canLoadNextMonth:visualEnd < monthLimit, months:calendarMonths(data.planStartStr,visualEnd)};
  });

  private async load(uid:string, start?:string, numDays?:string) {
    if (!start || !numDays) {
      const active = await this.planner.active(uid);
      if (!active) await this.router.navigate(['/planner/settings'],{replaceUrl:true});
      else await this.router.navigate([],{
        queryParams:{start:active.startDate,days:calendarDayCount(active.startDate,active.endDate)},replaceUrl:true,
      });
      return null;
    }

    const days = Number(numDays);
    if (!isCalendarDay(start) || !Number.isInteger(days) || days < 1 || days > MAX_PLAN_DAYS) {
      throw new RangeError('Rango del calendario inválido.');
    }
    const end = addCalendarDays(start,days-1);
    const {plan,dishes} = await this.planner.forRange(uid,start,end);
    const dishesMap = new Map(dishes.map(dish => [dish.id,dish]));
    const summary = plan ? preparationsForPlan(plan,dishesMap) : null;
    return {plan, dishesMap, planStartStr:start, planEndStr:end, currentParams:{start,days},
      batches:summary?.batches ?? [], variantWarnings:summary?.variantWarnings ?? []};
  }

  loadNextMonth() {
    const data = this.viewData();
    if (data?.canLoadNextMonth) this.extraMonth.set({start:data.planStartStr,end:calendarMonthEnd(data.visualEnd,1)});
  }

  // --- ACCIONES (Toolbar) ---

  print() {
    window.print();
  }

  async share() {
    const url = window.location.href;
    await navigator.clipboard.writeText(url);
    // Usar snackbar (inyectalo si no lo tienes)
    alert('Link copiado al portapapeles (Simulado)');
  }

  async deletePlan() {
    const plan = this.viewData()?.plan;
    const uid = this.currentUser()?.uid;
    if (!uid || !plan?.id || plan.ownerId !== uid || this.deleting()) return;
    const confirmed = await firstValueFrom(this.dialog.open(ConfirmActionComponent, {
      data:{title:'Borrar calendario', detail:'Solo se eliminará este calendario. Tus recetas y otros calendarios se conservarán.', action:'Borrar calendario'},
      autoFocus:'first-tabbable',
    }).afterClosed());
    if (!confirmed) return;

    this.deleting.set(true);
    this.errorMessage.set('');
    try {
      await this.removePlan.execute(uid, plan.id);
      await this.router.navigate(['/planner/settings'], { replaceUrl: true });
    } catch (error) {
      this.errorMessage.set(operationError(error,'borrar este calendario'));
    } finally {
      this.deleting.set(false);
    }
  }

  // --- LÓGICA VISUAL ---

  // Método helper para obtener nombre (ahora recibe los datos ya procesados)
  getDishName(dateISO: string, plan: MealPlan | null, map: Map<string, Dish>): string {
    if (!plan) return '—';
    const assignment = plan.assignments.find(day => day.date === dateISO);
    if (assignment?.memberServings?.every(serving => serving.mode === 'absent')) return NO_LUNCH;
    const dishId = assignment?.dishId;
    if (!dishId) return '—';
    return map.get(dishId)?.name ?? 'Plato no encontrado';
  }

  // Verifica si una fecha está DENTRO del rango planificado
  isInPlan(dateISO: string, startISO: string, endISO: string): boolean {
    return dateISO >= startISO && dateISO <= endISO;
  }

  // Verifica si una fecha ya pasó (Ayer o antes)
  isPast(dateISO: string): boolean {
    return dateISO < localDay();
  }

  async openDay(dateISO: string, data: NonNullable<ReturnType<typeof this.viewData>>) {
    if (!data.plan || !isCalendarDay(dateISO) || this.isPast(dateISO)) return;
    if (this.isInPlan(dateISO,data.planStartStr,data.planEndStr)) {
      await this.router.navigate(['/planner/day',dateISO], {queryParams:data.currentParams});
      return;
    }
    if (dateISO <= data.planEndStr) return;
    if (calendarDayCount(data.planStartStr,dateISO) > MAX_PLAN_DAYS) {
      this.errorMessage.set('Este calendario ya alcanzó el límite de ' + MAX_PLAN_DAYS + ' días.');
      return;
    }

    const selected = await firstValueFrom(this.dialog.open(DishSelectorDialogComponent,{
      data:{date:dateISO,dishes:[...data.dishesMap.values()]},width:'400px',
    }).afterClosed());
    const user = this.currentUser();
    if (!selected || !user) return;

    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const saved = await this.assign.execute(user.uid,data.planStartStr,data.planEndStr,dateISO,selected,true);
      await this.router.navigate([],{
        queryParams:{start:saved.startDate,days:calendarDayCount(saved.startDate,saved.endDate)},
      });
    } catch (error) {
      this.errorMessage.set(error instanceof ServingSelectionError ? error.message : operationError(error,'guardar el plato'));
    } finally {
      this.loading.set(false);
    }
  }

  isPlanFinished(end: string) { return localDay() >= end; }
}
