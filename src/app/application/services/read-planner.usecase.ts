import { Injectable, inject } from '@angular/core';
import { DISH_REPOSITORY, MEAL_PLAN_REPOSITORY, USER_REPOSITORY } from '../../core/tokens';

@Injectable()
export class ReadPlanner {
    private readonly plans = inject(MEAL_PLAN_REPOSITORY);
    private readonly dishes = inject(DISH_REPOSITORY);

    private readonly users = inject(USER_REPOSITORY);

    household(ownerId: string) { return this.users.get(ownerId); }

    active(ownerId: string) { return this.plans.findActivePlan(ownerId); }

    async forRange(ownerId: string, start: string, end: string) {
        const [plan, dishes] = await Promise.all([
            this.plans.getByRange(ownerId,start,end), this.dishes.listByUser(ownerId),
        ]);
        return {plan,dishes};
    }

    async overview(ownerId: string) {
        const [plan, dishes] = await Promise.all([this.active(ownerId),this.dishes.listByUser(ownerId)]);
        return {plan,dishes};
    }
}
