import { Injectable, inject } from '@angular/core';
import type { PlanPortions } from '../../domain/entities/meal-plan';
import { MEAL_PLAN_REPOSITORY, PLANNER_SERVICE } from '../../core/tokens';
import { SaveMealPlan } from './save-meal-plan.usecase';

@Injectable()
export class ProposeMealPlan {
    private planner = inject(PLANNER_SERVICE);
    private repo = inject(MEAL_PLAN_REPOSITORY);
    private save = inject(SaveMealPlan);

    async execute(ownerId: string, startDate: string, endDate: string, portions: PlanPortions) {
        const existing = await this.repo.getByRange(ownerId, startDate, endDate);
        if (existing) return existing;
        const plan = await this.planner.proposePlan({ ownerId, startDate, endDate, portions });
        await this.save.execute(plan);
        return plan;
    }
}
