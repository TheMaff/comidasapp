import type { Ingredient } from '../value-objects/ingredient';
import type { PilotDish, PilotIngredient, Preparation } from '../entities/pilot-week';

const g = (name: string, amount: number): PilotIngredient => ({ name, amount, unit: 'g' });
const ml = (name: string, amount: number): PilotIngredient => ({ name, amount, unit: 'ml' });

export const PREPARATIONS: readonly Preparation[] = [
    { id: 'pure', name: 'Puré de papas', ingredients: [g('Papas', 180), ml('Leche', 30), g('Mantequilla', 8)] },
    { id: 'pollo', name: 'Pollo al orégano', ingredients: [g('Pechuga de pollo deshuesada', 130), ml('Jugo de limón', 5), g('Orégano', 1)] },
    { id: 'fideos', name: 'Fideos', ingredients: [g('Fideos secos', 75)] },
    { id: 'bolo', name: 'Salsa boloñesa', ingredients: [g('Carne molida', 95), g('Tomate triturado', 110), g('Cebolla', 25)] },
    { id: 'nuggets', name: 'Nuggets', ingredients: [g('Nuggets de pollo', 110)] },
    { id: 'arroz', name: 'Arroz', ingredients: [g('Arroz seco', 70)] },
    { id: 'carne', name: 'Posta salteada', ingredients: [g('Posta rosada', 130), ml('Salsa de soya', 6)] },
    { id: 'tomate', name: 'Tomate al orégano', ingredients: [g('Tomate fresco', 90), g('Orégano', 1)] },
    { id: 'brocoli', name: 'Brócoli cocido', ingredients: [g('Brócoli', 90)] },
    { id: 'lasana', name: 'Láminas y bechamel', ingredients: [g('Láminas de lasaña', 65), ml('Leche', 100), g('Harina', 10), g('Mantequilla', 10)] },
];

export const DISHES: readonly PilotDish[] = [
    { id: 'pollo-pure', name: 'Pollo con puré', side: 'pure', protein: 'pollo',
        common: ['pollo', 'pure'], regular: [], simple: [], sides: ['tomate'] },
    { id: 'fideos-bolo', name: 'Fideos: boloñesa o nuggets', side: 'pasta', protein: 'carne',
        common: ['fideos'], regular: ['bolo'], simple: ['nuggets'] },
    { id: 'arroz-posta', name: 'Arroz con posta', side: 'arroz', protein: 'carne',
        common: ['arroz', 'carne'], regular: [], simple: [], sides: ['brocoli'] },
    { id: 'arroz-pollo', name: 'Arroz con pollo', side: 'arroz', protein: 'pollo',
        common: ['arroz', 'pollo'], regular: [], simple: [], sides: ['tomate'] },
    { id: 'lasana-bolo', name: 'Lasaña boloñesa o fideos con nuggets', side: 'pasta', protein: 'carne',
        common: [], regular: ['lasana', 'bolo'], simple: ['fideos', 'nuggets'] },
];

const DIRECTIONS: Record<string, string[]> = {
    'pollo-pure': ['Aliña el pollo con jugo de limón y orégano; cocínalo por completo.', 'Cuece las papas y haz el puré con leche y mantequilla.', 'Sirve con tomate al orégano aparte.'],
    'fideos-bolo': ['Cuece los fideos según el envase.', 'Sofríe la cebolla, cocina la carne molida por completo y añade tomate triturado.', 'Sirve la boloñesa aparte. Si usas la variante simple, prepara los nuggets según su envase.'],
    'arroz-posta': ['Cuece el arroz.', 'Corta y saltea la posta con salsa de soya.', 'Sirve con brócoli aparte.'],
    'arroz-pollo': ['Aliña el pollo con jugo de limón y orégano; cocínalo por completo.', 'Cuece el arroz y corta el tomate para servir al lado.'],
    'lasana-bolo': ['Prepara una bechamel con mantequilla, harina y leche.', 'Alterna láminas, boloñesa y bechamel. Hornea según las indicaciones de la pasta.', 'Para la variante simple, sirve fideos con nuggets en vez de lasaña.'],
};

const STARTER_TAG = 'receta base:';

export function starterCatalog(ownerId: string) {
    const preparations = new Map(PREPARATIONS.map(item => [item.id, item]));
    return DISHES.map(dish => {
        const ingredients = [...new Set([...dish.common, ...dish.regular, ...(dish.sides ?? [])])]
            .flatMap(id => preparations.get(id)?.ingredients ?? [])
            .reduce<PilotIngredient[]>((total, item) => {
                const found = total.find(other => other.name === item.name && other.unit === item.unit);
                if (found) found.amount += item.amount;
                else total.push({ ...item });
                return total;
            }, []);
        const allergens = [
            ...(['pure'].includes(dish.side) || dish.id === 'lasana-bolo' ? ['leche', 'lácteos', 'lactosa'] : []),
            ...(['pasta'].includes(dish.side) ? ['trigo', 'gluten'] : []),
            ...(dish.id === 'arroz-posta' ? ['soya'] : []),
        ];
        return {
            id: ownerId + '__receta_base_' + dish.id,
            ownerId, name: dish.name, servings: 1, ingredients,
            steps: DIRECTIONS[dish.id],
            tags: [STARTER_TAG + dish.id, 'acompañamiento: ' + dish.side, 'proteína: ' + dish.protein, ...allergens],
        };
    });
}

export function starterDishFor(recipe: { tags: string[]; ingredients: readonly Ingredient[] }) {
    if (recipe.ingredients.some(item => typeof item?.preparation === 'string' && item.preparation.trim())) return undefined;
    const key = recipe.tags.find(tag => tag.startsWith(STARTER_TAG))?.slice(STARTER_TAG.length);
    const template = DISHES.find(dish => dish.id === key);
    const original = starterCatalog('').find(dish => dish.tags.includes(STARTER_TAG + key));
    if (!template || !original) return undefined;
    // No sustituir una receta editada por las cantidades del ejemplo.
    const signature = (items: readonly PilotIngredient[]) => items.map(item =>
        JSON.stringify([item.name, item.unit, item.amount])).sort().join('|');
    return signature(recipe.ingredients) === signature(original.ingredients) ? template : undefined;
}
