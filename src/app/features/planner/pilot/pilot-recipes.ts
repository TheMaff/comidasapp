import type { PilotDish, PilotIngredient, Preparation } from '../../../domain/entities/pilot-week';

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
