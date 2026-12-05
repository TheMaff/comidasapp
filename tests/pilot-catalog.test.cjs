const assert = require('node:assert/strict');
const test = require('node:test');
const { Dish } = require('../.pilot-test/domain/entities/dish');
const { adaptPilotCatalog } = require('../.pilot-test/domain/entities/pilot-catalog');
const { planPilot } = require('../.pilot-test/domain/entities/pilot-week');

const recipe = (overrides = {}) => Dish.fromPrimitives({
    id: 'arroz', ownerId: 'prueba', name: 'Arroz con pollo', servings: 4,
    ingredients: [{ name: ' Arroz ', amount: 200, unit: 'g' }],
    tags: ['Acompañamiento: Arroz', 'Proteína: Pollo'], steps: [], ...overrides,
});

test('escala el recetario sin tocar sus ingredientes originales', () => {
    const original = recipe();
    for (const [basis, expected] of [['whole-recipe', 300], ['per-serving', 1200]]) {
        const { dishes, preparations } = adaptPilotCatalog([original], basis);
        const plan = planPilot(dishes, preparations, 6, 0, 5);
        assert.deepEqual(plan.ingredients, [{ name: 'Arroz', amount: expected, unit: 'g' }]);
        assert.equal(plan.lunches.length, 1);
        assert.equal(plan.batches[0].portions, 6);
    }
    assert.equal(original.ingredients[0].amount, 200);
});

test('excluye recetas que no se pueden calcular, aun con documentos antiguos incompletos', () => {
    const invalid = [
        recipe({ id: 'uno', name: 'Sin ingredientes', ingredients: undefined }),
        recipe({ id: 'dos', name: 'Sin rendimiento', servings: 0 }),
        recipe({ id: 'tres', name: 'Sin cantidad', ingredients: [{ name:'Pollo', unit:'g' }] }),
        recipe({ id: 'cuatro', name: 'Sin unidad', ingredients: [{ name:'Tomate', amount:120 }] }),
        recipe({ id: 'cinco', name: 'Nombre numérico', ingredients: [{ name:42, amount:120, unit:'g' }] }),
    ];
    assert.deepEqual(adaptPilotCatalog(invalid, 'whole-recipe'), {
        dishes: [], preparations: [], excluded: ['Sin ingredientes', 'Sin rendimiento', 'Sin cantidad', 'Sin unidad', 'Nombre numérico'],
    });
    assert.equal(adaptPilotCatalog([invalid[1]], 'per-serving').dishes.length, 1);
});

test('usa etiquetas explícitas y no inventa categorías de un nombre', () => {
    const result = adaptPilotCatalog([recipe(), recipe({ id:'pasta', name:'Fideos', tags: undefined })], 'per-serving');
    assert.equal(result.dishes[0].protein, 'pollo');
    assert.equal(result.dishes[0].side, 'arroz');
    assert.equal(result.dishes[1].side, '');
    assert.deepEqual(result.dishes[1].simple, []);
});

test('no incluye ingredientes de cantidad cero en la compra', () => {
    const { dishes, preparations } = adaptPilotCatalog([recipe({
        ingredients: [{ name:'Papas', amount:0, unit:'g' }],
    })], 'per-serving');
    assert.deepEqual(planPilot(dishes, preparations, 4, 0, 5).ingredients, []);
});
