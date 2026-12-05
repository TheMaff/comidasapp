import type { Dish } from '../entities/dish';
import type { FamilyMember } from '../entities/user-profile';
import type { MemberServing, ServingMode } from '../entities/meal-plan';
import { PREPARATIONS, starterDishFor } from './starter-recipes';

export const NO_LUNCH = 'Nadie almuerza';
export const EATING_OUT = 'Comemos fuera';
const names = new Map(PREPARATIONS.map(item => [item.id, item.name]));

export function servingOptions(dish: Dish): { value: ServingMode; label: string }[] {
    const template = starterDishFor(dish);
    return [
        {value: 'regular', label: template?.regular.length ? template.regular.map(id => names.get(id)).join(' + ') : 'Plato tal cual'},
        ...(template?.sides?.length ? [{value: 'withoutSides' as const, label: 'Sin guarnición'}] : []),
        ...(template?.simple.length ? [{value: 'simple' as const, label: template.simple.map(id => names.get(id)).join(' + ')}] : []),
        ...(template?.common.length && (template.regular.length || template.sides?.length) ? [{value: 'base' as const, label: 'Solo la base'}] : []),
        {value: 'absent', label: 'No almuerza'},
    ];
}

export function describeServings(dish: Dish, servings: readonly MemberServing[], dishes: ReadonlyMap<string, Dish>) {
    const options = new Map(servingOptions(dish).map(option => [option.value, option.label]));
    const counts = new Map<string,number>();
    for (const serving of servings) {
        if (serving.mode === 'absent') continue;
        const side = serving.sideDishId ? dishes.get(serving.sideDishId)?.name ?? 'Acompañamiento no disponible' : '';
        const label = (options.get(serving.mode) ?? 'Revisar variante') + (side ? ' + ' + side : '');
        counts.set(label,(counts.get(label) ?? 0) + 1);
    }
    return [...counts].map(([label,count]) => ({label,count}));
}

const normalize = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = (value: string) => normalize(value).split(/[^a-z0-9]+/).filter(Boolean).join(' ');

// Conservative check for declared tags and literal ingredient names, not a medical
// guarantee or a substitute for reading labels on packaged ingredients.
export function matchesRestriction(dish: Dish, members: readonly FamilyMember[], mode: ServingMode = 'regular') {
    if (mode === 'absent') return false;
    const template = starterDishFor(dish);
    const ids = template ? [
        ...template.common,
        ...(mode === 'simple' ? template.simple : mode === 'base' ? [] : template.regular),
        ...(mode === 'regular' ? template.sides ?? [] : []),
    ] : [];
    const variantIngredients = PREPARATIONS.filter(p => ids.includes(p.id)).flatMap(p => p.ingredients);
    const names = [...dish.tags, ...dish.ingredients.map(i => i?.name), ...variantIngredients.map(i => i.name)]
        .filter((name): name is string => typeof name === 'string').map(words);
    return members.flatMap(member => [...(member.allergies ?? []), ...(member.intolerances ?? [])])
        .map(words).some(restriction => restriction && names.some(name => (' ' + name + ' ').includes(' ' + restriction + ' ')));
}
