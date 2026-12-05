import { Injectable, inject } from '@angular/core';
import { DISH_REPOSITORY, MEAL_PLAN_REPOSITORY } from '../../core/tokens';
import { calendarDayCount, isCalendarDay } from '../../domain/value-objects/calendar-day';

export const MAX_PLAN_DAYS = 60;

@Injectable()
export class AssignPlannedDish {
    private readonly plans = inject(MEAL_PLAN_REPOSITORY);
    private readonly dishes = inject(DISH_REPOSITORY);

    async execute(ownerId: string, start: string, end: string, date: string, dishId: string, extend = false) {
        if (!isCalendarDay(date) || date < start || (date > end && !extend)
            || calendarDayCount(start,date) > MAX_PLAN_DAYS) throw new RangeError('Fecha fuera del calendario.');
        const [plan, dish] = await Promise.all([
            this.plans.getByRange(ownerId,start,end), this.dishes.getById(dishId),
        ]);
        if (plan?.ownerId !== ownerId || dish?.ownerId !== ownerId) throw new Error('Plan o receta no disponible.');
        plan.assignDish(date,dishId);
        if (extend) plan.extendTo(date);
        await this.plans.save(plan);
        return plan;
    }
}
