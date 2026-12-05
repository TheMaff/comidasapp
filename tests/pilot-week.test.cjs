const assert = require('node:assert/strict');
const test = require('node:test');
const { planPilot } = require('../.pilot-test/domain/entities/pilot-week');
const { DISHES, PREPARATIONS } = require('../.pilot-test/features/planner/pilot/pilot-recipes');

test('propone cinco almuerzos distintos y evita repetir acompañamiento si hay alternativas', () => {
    const { lunches } = planPilot(DISHES, PREPARATIONS, 3, 1, 5);
    assert.equal(new Set(lunches.map(dish => dish.id)).size, 5);
    assert.ok(lunches.every((dish, index) => index === 0 || dish.side !== lunches[index - 1].side));
});

test('reúne la boloñesa de dos platos y escala las variantes por grupo', () => {
    const { batches, ingredients } = planPilot(DISHES, PREPARATIONS, 3, 1, 5);
    const portions = id => batches.find(batch => batch.id === id)?.portions;
    assert.equal(portions('bolo'), 6);
    assert.equal(portions('nuggets'), 2);
    assert.equal(portions('fideos'), 5);
    assert.equal(portions('pollo'), 8);
    assert.equal(ingredients.find(item => item.name === 'Leche').amount, 420);
});

test('sin variantes simples no añade sus preparaciones a la compra', () => {
    const { batches } = planPilot(DISHES, PREPARATIONS, 2, 0, 5);
    assert.equal(batches.find(batch => batch.id === 'nuggets'), undefined);
    assert.equal(batches.find(batch => batch.id === 'bolo').portions, 4);
});

test('deja días libres sin inventar recetas y maneja un recetario vacío', () => {
    assert.equal(planPilot(DISHES.slice(0, 1), PREPARATIONS, 2, 0, 7).lunches.length, 1);
    assert.deepEqual(planPilot([], PREPARATIONS, 2, 0, 7), { lunches: [], batches: [], ingredients: [] });
});

test('una porción sin brócoli conserva la base y evita sumar el acompañamiento', () => {
    const { batches } = planPilot(DISHES, PREPARATIONS, 2, 1, 5, 1);
    const portions = id => batches.find(batch => batch.id === id)?.portions;
    assert.equal(portions('brocoli'), 2);
    assert.equal(portions('tomate'), 4);
    assert.equal(portions('bolo'), 6);
    assert.equal(portions('pollo'), 8);
});
