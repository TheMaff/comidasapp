const test = require('node:test');
const assert = require('node:assert/strict');
const { Dish } = require('../.pilot-test/domain/entities/dish');
const { MealPlan } = require('../.pilot-test/domain/entities/meal-plan');
const { starterCatalog } = require('../.pilot-test/domain/catalog/starter-recipes');
const { preparationsForPlan, plannedRecipeIds } = require('../.pilot-test/domain/catalog/plan-preparations');
const { servingOptions, matchesRestriction } = require('../.pilot-test/domain/catalog/meal-variants');

const date = '2026-12-08';
const pasta = Dish.fromPrimitives(starterCatalog('user').find(recipe => recipe.id.endsWith('fideos-bolo')));
const salad = Dish.fromPrimitives({ id: 'ensalada', ownerId: 'user', name: 'Ensalada', servings: 3, steps: [],
    ingredients: [{ name: 'Lechuga', amount: 40, unit: 'g' }] });
const recipes = new Map([pasta, salad].map(recipe => [recipe.id, recipe]));
const newPlan = () => MealPlan.fromPrimitives({ id: 'plan', ownerId: 'user', startDate: date, endDate: date,
    portions: { regular: 3, withoutSides: 0, simple: 1 }, assignments: [{ date, dishId: pasta.id }] });
const quantities = plan => Object.fromEntries(preparationsForPlan(plan, recipes).ingredients.map(item => [item.name, item.amount]));
const person = (memberId, mode, sideDishId) => ({ memberId, mode, ...(sideDishId ? {sideDishId} : {}) });

test('los planes guardados sin variantes conservan las cantidades anteriores', () => {
    const totals = quantities(newPlan());
    assert.equal(totals['Fideos secos'], 300);
    assert.equal(totals['Carne molida'], 285);
    assert.equal(totals['Nuggets de pollo'], 110);
});

test('cuenta la base una vez por persona, el extra elegido y nada por ausentes', () => {
    const plan = newPlan();
    plan.assignDish(date, pasta.id, [person('a','regular',salad.id), person('b','regular'),
        person('c','absent'), person('d','simple')]);
    const hydrated = MealPlan.fromPrimitives(JSON.parse(JSON.stringify(plan.toPrimitives())));
    const totals = quantities(hydrated);
    assert.equal(totals['Fideos secos'], 225);
    assert.equal(totals['Carne molida'], 190);
    assert.equal(totals['Nuggets de pollo'], 110);
    assert.equal(totals['Lechuga'], 40);
    assert.deepEqual(plannedRecipeIds(hydrated), [pasta.id, salad.id]);
});

test('solo la base permite reemplazar la salsa por un acompañamiento de Mis recetas', () => {
    const plan = newPlan();
    plan.assignDish(date, pasta.id, [person('a','base',salad.id)]);
    assert.deepEqual(quantities(plan), { 'Fideos secos': 75, Lechuga: 40 });
    assert.ok(servingOptions(pasta).some(option => option.value === 'base'));
});

test('un almuerzo sin comensales no agrega ingredientes ni requiere recetas', () => {
    const plan = newPlan();
    plan.assignDish(date, pasta.id, [person('a','absent')]);
    assert.deepEqual(quantities(plan), {});
    assert.deepEqual(plannedRecipeIds(plan), []);
    plan.assignDish(date, salad.id);
    assert.equal(plan.assignments[0].memberServings, undefined);
});

test('detecta restricciones declaradas en la base, variante o receta extra', () => {
    const member = (...allergies) => [{id:'a',name:'A',birthDate:'2000-01-01',allergies}];
    assert.equal(matchesRestriction(pasta, member(' TRÍGO '), 'base'), true);
    assert.equal(matchesRestriction(pasta, member('nuggets'), 'simple'), true);
    assert.equal(matchesRestriction(pasta, member('trigo'), 'absent'), false);
    assert.equal(matchesRestriction(salad, member('lechuga')), true);
    assert.equal(matchesRestriction(salad, member('leche')), false);
});

test('editar la receta conserva las porciones normales y señala la variante que ya no puede calcular', () => {
    const plan = newPlan();
    plan.assignDish(date, pasta.id, [person('a','regular'), person('b','regular'),
        person('c','regular'), person('d','simple',salad.id)]);
    const original = pasta.toPrimitives();
    const edited = Dish.fromPrimitives({...original, ingredients: original.ingredients.map(ingredient =>
        ingredient.name === 'Carne molida' ? {...ingredient, amount: 100} : ingredient)});
    const result = preparationsForPlan(plan, new Map([...recipes, [edited.id, edited]]));
    const totals = Object.fromEntries(result.ingredients.map(item => [item.name, item.amount]));
    assert.equal(totals['Fideos secos'], 225);
    assert.equal(totals['Carne molida'], 300);
    assert.equal(totals['Nuggets de pollo'], undefined);
    assert.equal(totals['Lechuga'], 40);
    assert.deepEqual(result.variantWarnings, [{date, name:pasta.name}]);
});

test('comer fuera excluye el día y deshacer recupera las variantes sin modificar la receta', () => {
    const plan = newPlan();
    const selections = [person('a','regular',salad.id), person('d','simple')];
    plan.assignDish(date,pasta.id,selections);
    const before = quantities(plan);
    plan.setEatingOut(date,true);
    assert.equal(plan.assignments[0].eatingOut,true);
    assert.deepEqual(plan.assignments[0].memberServings,selections);
    assert.deepEqual(plannedRecipeIds(plan),[]);
    assert.deepEqual(quantities(plan),{});
    plan.setEatingOut(date,false);
    assert.equal(plan.assignments[0].eatingOut,undefined);
    assert.deepEqual(plan.assignments[0].memberServings,selections);
    assert.deepEqual(quantities(plan),before);
});
