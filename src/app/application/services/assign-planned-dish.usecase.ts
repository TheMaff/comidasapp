import { Injectable, inject } from '@angular/core';
import { DISH_REPOSITORY, MEAL_PLAN_REPOSITORY, USER_REPOSITORY } from '../../core/tokens';
import { calendarDayCount, isCalendarDay, localDay } from '../../domain/value-objects/calendar-day';

import { matchesRestriction, servingOptions } from '../../domain/catalog/meal-variants';
import type { MemberServing } from '../../domain/entities/meal-plan';

export class ServingSelectionError extends Error {}

export const MAX_PLAN_DAYS = 60;

@Injectable()
export class AssignPlannedDish {
    private readonly plans = inject(MEAL_PLAN_REPOSITORY);
    private readonly dishes = inject(DISH_REPOSITORY);

    private readonly profiles = inject(USER_REPOSITORY);

    async setTodayEatingOut(ownerId: string, planId: string, date: string, eatingOut: boolean) {
        if (date !== localDay()) throw new RangeError('El día cambió. Abre Inicio para ver el plan de hoy.');
        return this.plans.setEatingOut(ownerId,planId,date,eatingOut);
    }

    async execute(ownerId: string, start: string, end: string, date: string, dishId: string, extend = false, memberServings?: readonly MemberServing[]) {
        if (!isCalendarDay(date) || date < start || (date > end && !extend)
            || calendarDayCount(start,date) > MAX_PLAN_DAYS) throw new RangeError('Fecha fuera del calendario.');
        const [plan, dish, profile] = await Promise.all([
            this.plans.getByRange(ownerId,start,end), this.dishes.getById(dishId), this.profiles.get(ownerId),
        ]);
        if (plan?.ownerId !== ownerId || dish?.ownerId !== ownerId) throw new Error('Plan o receta no disponible.');
        const members = profile?.members ?? [];
        if (memberServings) {
            const memberIds = new Set(memberServings.map(selection => selection.memberId));
            if (!members.length || memberServings.length !== members.length
                || memberIds.size !== members.length || members.some(member => !memberIds.has(member.id))) {
                throw new ServingSelectionError('El grupo familiar cambió. Vuelve a abrir el día y revisa quién almuerza.');
            }
            const options = new Set(servingOptions(dish).map(option => option.value));
            const sideIds = [...new Set(memberServings.flatMap(selection => selection.sideDishId ? [selection.sideDishId] : []))];
            const sides = new Map(await Promise.all(sideIds.map(async id => [id, await this.dishes.getById(id)] as const)));
            for (const selection of memberServings) {
                const member = members.find(candidate => candidate.id === selection.memberId)!;
                const side = selection.sideDishId ? sides.get(selection.sideDishId) : null;
                if (!options.has(selection.mode) || (selection.sideDishId &&
                    (selection.mode === 'absent' || !side || side.ownerId !== ownerId || side.id === dishId))) {
                    throw new ServingSelectionError('Elige una variante o un acompañamiento disponible en Mis recetas.');
                }
                if (matchesRestriction(dish, [member], selection.mode) || (side && matchesRestriction(side, [member]))) {
                    throw new ServingSelectionError('La selección coincide con una restricción de ' + member.name + '. Revisa los ingredientes.');
                }
            }
        } else if (matchesRestriction(dish, members) || (plan.portions.simple && matchesRestriction(dish, members, 'simple'))) {
            throw new ServingSelectionError('La receta coincide con una restricción del grupo familiar.');
        }
        plan.assignDish(date,dishId,memberServings);
        if (extend) plan.extendTo(date);
        await this.plans.save(plan);
        return plan;
    }
}
