export interface PilotIngredient {
    name: string;
    amount: number;
    unit: string;
}

export interface Preparation {
    id: string;
    name: string;
    sharedKey?: string;
    // Cantidades por porción de esta preparación, no del plato completo.
    ingredients: readonly PilotIngredient[];
}

export interface PilotDish {
    id: string;
    name: string;
    side: string;
    protein: string;
    common: readonly string[];
    regular: readonly string[];
    simple: readonly string[];
    sides?: readonly string[];
}

export function planPilot(
    dishes: readonly PilotDish[],
    preparations: readonly Preparation[],
    regularPortions: number,
    simplePortions: number,
    days: number,
    withoutSides = 0
) {
    const assigned: PilotDish[] = [];
    const lunches = Array.from({ length: Math.min(days, dishes.length) }, (_, index) => {
        // Una receta por semana. Si hay alternativas, no repetir el acompañamiento
        // ni la proteína del día anterior. El orden del recetario deshace empates.
        const previous = index === 0 ? undefined : assigned[index - 1];
        const candidates = dishes.filter(dish => !assigned.includes(dish));
        const score = (dish: PilotDish) =>
            Number(!!dish.side && dish.side === previous?.side) * 2
            + Number(!!dish.protein && dish.protein === previous?.protein);
        const dish = candidates.reduce((best, next) => score(next) < score(best) ? next : best);
        assigned.push(dish);
        return dish;
    });
    return { lunches, ...summarizePreparations(lunches, preparations, regularPortions, simplePortions, withoutSides) };
}

export function summarizePreparations(
    lunches: readonly PilotDish[], preparations: readonly Preparation[],
    regularPortions: number, simplePortions: number, withoutSides = 0,
) {
    const byId = new Map(preparations.map(preparation => [preparation.id, preparation]));
    const totals = new Map<string, number>();
    const count = (ids: readonly string[], portions: number) => {
        if (portions <= 0) return;
        for (const id of new Set(ids)) {
            if (!byId.has(id)) throw new Error('Preparación no encontrada: ' + id);
            totals.set(id, (totals.get(id) ?? 0) + portions);
        }
    };
    for (const dish of lunches) {
        count(dish.common, regularPortions + simplePortions + withoutSides);
        count(dish.regular.filter(id => !dish.common.includes(id)), regularPortions + withoutSides);
        count(dish.simple.filter(id => !dish.common.includes(id)), simplePortions);
        count((dish.sides ?? []).filter(id => !dish.common.includes(id) && !dish.regular.includes(id)), regularPortions);
    }
    return ingredientsForPortions(preparations, totals);
}

export function ingredientsForPortions(preparations: readonly Preparation[], totals: ReadonlyMap<string, number>) {
    const byId = new Map(preparations.map(preparation => [preparation.id, preparation]));
    const batches = preparations.flatMap(preparation => {
        const portions = totals.get(preparation.id);
        return portions ? [{ id: preparation.id, name: preparation.name, portions }] : [];
    });
    const ingredients = new Map<string, PilotIngredient>();
    for (const batch of batches) {
        for (const item of byId.get(batch.id)!.ingredients) {
            if (item.amount === 0) continue;
            const key = item.name.trim().toLowerCase() + '|' + item.unit.trim().toLowerCase();
            const previous = ingredients.get(key);
            ingredients.set(key, { ...item, amount: (previous?.amount ?? 0) + item.amount * batch.portions });
        }
    }
    return { batches, ingredients: [...ingredients.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')) };
}
