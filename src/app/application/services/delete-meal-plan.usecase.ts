import { Injectable, inject } from '@angular/core';
import { MEAL_PLAN_REPOSITORY } from '../../core/tokens';
@Injectable()
export class DeleteMealPlan {
    private readonly repo = inject(MEAL_PLAN_REPOSITORY);
    execute(ownerId:string, planId:string) { return this.repo.delete(ownerId, planId); }
}
