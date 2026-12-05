// src/app/domain/entities/meal-plan.ts

export type ServingMode = 'regular' | 'withoutSides' | 'simple' | 'base' | 'absent';

export interface MemberServing {
    memberId: string;
    mode: ServingMode;
    sideDishId?: string;
}


export interface MealAssignment {
    date: string;    // ISO yyyy-mm-dd
    dishId: string;  // ID del plato
    memberServings?: MemberServing[];
    eatingOut?: boolean;
}

export function isHomeLunch(assignment: MealAssignment): boolean {
    return !assignment.eatingOut
        && (!assignment.memberServings || assignment.memberServings.some(serving => serving.mode !== 'absent'));
}

// DTO interno para las propiedades crudas (lo que guardamos en BD)
export interface PlanPortions {
    regular: number;
    withoutSides: number;
    simple: number;
}

export interface MealPlanProps {
    id: string;
    ownerId: string;
    startDate: string;
    endDate: string;
    assignments: MealAssignment[];
    portions?: PlanPortions;
    createdAt?: string;
    updatedAt?: string;
}

/**
 * Entidad Rica: MealPlan (Plan de Comidas)
 * Encapsula la lógica de asignación de platos a días.
 */
export class MealPlan {

    constructor(private props: MealPlanProps) { }

    // --- Getters (Encapsulamiento) ---
    get id(): string { return this.props.id; }
    get ownerId(): string { return this.props.ownerId; }
    get startDate(): string { return this.props.startDate; }
    get endDate(): string { return this.props.endDate; }
    get portions(): PlanPortions { return this.props.portions ?? { regular: 1, withoutSides: 0, simple: 0 }; }

    // Devolvemos una copia para evitar mutaciones externas accidentales
    get assignments(): MealAssignment[] { return this.props.assignments.map(a => ({ ...a, ...(a.memberServings ? { memberServings: a.memberServings.map(s => ({ ...s })) } : {}) })); }

    // --- LÓGICA DE DOMINIO (El Cerebro) ---

    /**
     * Obtiene el ID del plato asignado para una fecha específica.
     * Retorna null si no hay nada asignado.
     */
    getDishIdForDate(dateISO: string): string | null {
        const match = this.props.assignments.find(a => a.date === dateISO);
        return match ? match.dishId : null;
    }

    /**
     * Asigna (o reasigna) un plato a una fecha.
     * Maneja la lógica de buscar si ya existe y actualizarlo, o crear uno nuevo.
     */
    assignDish(dateISO: string, dishId: string, memberServings?: readonly MemberServing[]): void {
        const index = this.props.assignments.findIndex(a => a.date === dateISO);

        const assignment = { date: dateISO, dishId,
            ...(memberServings ? { memberServings: memberServings.map(s => ({ ...s })) } : {}) };
        if (index >= 0) this.props.assignments[index] = assignment;
        else this.props.assignments.push(assignment);

        this.touch(); // Actualizamos fecha de modificación
    }

    /**
     * Elimina la asignación de un día (limpiar el día).
     */
    setEatingOut(dateISO: string, eatingOut: boolean): void {
        const index = this.props.assignments.findIndex(assignment => assignment.date === dateISO);
        if (index < 0) throw new RangeError('No hay un almuerzo registrado para ese día.');
        const { eatingOut: previous, ...assignment } = this.props.assignments[index];
        if (!!previous === eatingOut) return;
        this.props.assignments[index] = eatingOut ? {...assignment, eatingOut:true} : assignment;
        this.touch();
    }

    removeAssignment(dateISO: string): void {
        this.props.assignments = this.props.assignments.filter(a => a.date !== dateISO);
        this.touch();
    }

    /**
     * Verifica si una fecha está dentro del rango del plan.
     */
    includesDate(dateISO: string): boolean {
        return dateISO >= this.props.startDate && dateISO <= this.props.endDate;
    }

    /**
     * Extiende la fecha de fin del plan si la nueva fecha es posterior.
     */
    extendTo(dateISO: string): void {
        if (dateISO > this.props.endDate) {
            this.props.endDate = dateISO;
            this.touch();
        }
    }

    // Actualiza el timestamp de modificación
    private touch(): void {
        this.props.updatedAt = new Date().toISOString();
    }

    // --- MAPPERS (Infraestructura <-> Dominio) ---

    static fromPrimitives(props: MealPlanProps): MealPlan {
        return new MealPlan({
            ...props,
            // Aseguramos que assignments sea un array
            assignments: props.assignments || []
        });
    }

    toPrimitives(): MealPlanProps {
        return { ...this.props };
    }
}