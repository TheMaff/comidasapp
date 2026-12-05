import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';

import { AppShellComponent } from './app-shell/app-shell.component';

import { configuredFirestore } from '../infrastructure/firebase/configured-firestore';
import { provideFirestore } from '@angular/fire/firestore';
import { authGuard } from '../guards/auth.guard';
import { DISH_REPOSITORY, MEAL_PLAN_REPOSITORY, PLANNER_SERVICE, USER_REPOSITORY } from '../core/tokens';
import { DishFirebaseRepository } from '../infrastructure/firebase/repositories/dish.firebase.repository';
import { MealPlanFirebaseRepository } from '../infrastructure/firebase/repositories/mealplan.firebase.repository';
import { UserFirebaseRepository } from '../infrastructure/firebase/repositories/user.firebase.repository';
import { CreateDish } from '../application/services/create-dishes.usecase';
import { GenerateShoppingList } from '../application/services/generate-shopping-list.usecase';
import { GetMealPlanByRange } from '../application/services/get-meal-plan-by-range.usecase';
import { ReadPlanner } from '../application/services/read-planner.usecase';
import { EditRecipe } from '../application/services/edit-recipe.usecase';
import { AssignPlannedDish } from '../application/services/assign-planned-dish.usecase';
import { ManageCatalog } from '../application/services/manage-catalog.usecase';
import { DeleteMealPlan } from '../application/services/delete-meal-plan.usecase';
import { GetUserProfile } from '../application/services/get-user-profile.usecase';
import { ListUserDishes } from '../application/services/list-user-dishes.usecase';
import { ProposeMealPlan } from '../application/services/propose-meal-plan.usecase';
import { SaveMealPlan } from '../application/services/save-meal-plan.usecase';
import { SaveUserProfile } from '../application/services/save-user-profile.usecase';
import { SimpleHeuristicPlannerService } from '../application/services/simple-heuristic-planner.service';

const routes: Routes = [{
    path: '',
    component: AppShellComponent,
    canActivate: [authGuard],
    providers: [
        provideFirestore(() => configuredFirestore()),
        { provide: DISH_REPOSITORY, useClass: DishFirebaseRepository },
        { provide: USER_REPOSITORY, useClass: UserFirebaseRepository },
        { provide: MEAL_PLAN_REPOSITORY, useClass: MealPlanFirebaseRepository },
        { provide: PLANNER_SERVICE, useClass: SimpleHeuristicPlannerService },
        CreateDish, GenerateShoppingList, GetMealPlanByRange, GetUserProfile,
        ReadPlanner, EditRecipe, AssignPlannedDish, ManageCatalog, DeleteMealPlan, ListUserDishes, ProposeMealPlan, SaveMealPlan, SaveUserProfile,
    ],
    children: [
        { path: 'dashboard', loadChildren: () => import('../features/dashboard/dashboard.routes') },
        { path: 'profile', loadChildren: () => import('../features/profile/profile.routes') },
        { path: 'dishes', loadChildren: () => import('../features/dishes/dishes.routes') },
        { path: 'planner', loadChildren: () => import('../features/planner/planner.routes') },
        { path: 'shopping-list', loadChildren: () => import('../features/shopping-list/shopping-list.routes') },
        { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
}];

@NgModule({
    declarations: [AppShellComponent],
    imports: [
        CommonModule,
        RouterModule.forChild(routes),
        MatButtonModule,
        MatDividerModule,
        MatIconModule,
        MatListModule,
        MatMenuModule,
        MatSidenavModule,
        MatToolbarModule
    ],
    exports: [AppShellComponent]
})
export class LayoutModule { }
