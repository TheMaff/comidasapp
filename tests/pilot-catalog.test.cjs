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

const { MealPlan } = require('../.pilot-test/domain/entities/meal-plan');
const { starterCatalog } = require('../.pilot-test/domain/catalog/starter-recipes');
const { preparationsForPlan } = require('../.pilot-test/domain/catalog/plan-preparations');

test('el calendario real reúne la boloñesa de dos platos y las variantes', () => {
    const starter = starterCatalog('familia');
    assert.equal(starter.length, 5);
    assert.ok(starter.every(d => d.ownerId === 'familia' && d.steps.length > 0));
    assert.ok(starter.every(d => !starterCatalog('otra').some(other => other.id === d.id)));
    const chosen = starter.filter(d => d.id.endsWith('fideos-bolo') || d.id.endsWith('lasana-bolo'));
    const plan = MealPlan.fromPrimitives({
        id:'plan', ownerId:'familia', startDate:'2026-12-07', endDate:'2026-12-08',
        assignments:chosen.map((d,i) => ({date:'2026-12-0' + (7+i),dishId:d.id})),
        portions:{regular:2,withoutSides:1,simple:1},
    });
    const byId = new Map(chosen.map(d => [d.id,Dish.fromPrimitives(d)]));
    const result = preparationsForPlan(plan, byId);
    assert.equal(result.batches.find(item => item.id === 'bolo').portions, 6);
    assert.equal(result.batches.find(item => item.id === 'nuggets').portions, 2);
    assert.equal(result.ingredients.find(item => item.name === 'Carne molida').amount, 570);
    const changed = chosen[0];
    byId.set(changed.id,Dish.fromPrimitives({...changed,ingredients:[{name:'Pollo',unit:'g',amount:100}]}));
    const edited = preparationsForPlan(plan, byId);
    assert.equal(edited.ingredients.find(item => item.name === 'Pollo').amount, 400);
});

test('agrupa tandas de recetas propias sin duplicar ingredientes ni contar ausentes', () => {
    const { MealPlan } = require('../.pilot-test/domain/entities/meal-plan');
    const { preparationsForPlan } = require('../.pilot-test/domain/catalog/plan-preparations');
    const date = '2026-12-08';
    const friday = '2026-12-11';
    const pasta = recipe({id:'fideos-casa',name:'Fideos de casa',ingredients:[
        {name:'Fideos',unit:'g',amount:75},
        {name:'Carne molida',unit:'g',amount:95,preparation:'Salsa boloñesa'},
        {name:'Tomate',unit:'g',amount:110,preparation:'Salsa boloñesa'},
    ]});
    const lasagna = recipe({id:'lasana-casa',name:'Lasaña de casa',ingredients:[
        {name:'Láminas',unit:'g',amount:65},
        {name:'Carne molida',unit:'g',amount:100,preparation:'  SALSA   BOLONESA '},
        {name:'Tomate',unit:'g',amount:120,preparation:'SALSA BOLONESA'},
    ]});
    const dishes = new Map([[pasta.id,pasta],[lasagna.id,lasagna]]);
    const plan = MealPlan.fromPrimitives({id:'p',ownerId:'prueba',startDate:date,endDate:friday,
        assignments:[{date,dishId:pasta.id},{date:friday,dishId:lasagna.id}],portions:{regular:4,simple:0,withoutSides:0}});
    plan.assignDish(date,pasta.id,[{memberId:'a',mode:'regular'},{memberId:'b',mode:'absent'}]);
    const summary = preparationsForPlan(plan,dishes);
    const sauce = summary.batches.find(part => part.id === 'bolo');
    assert.equal(sauce.portions,5);
    assert.deepEqual(sauce.dates,[date,friday]);
    for (const items of [sauce.ingredients, summary.ingredients]) {
        assert.equal(items.find(item => item.name === 'Carne molida').amount,495);
        assert.equal(items.find(item => item.name === 'Tomate').amount,590);
    }
    assert.equal(summary.ingredients.find(item => item.name === 'Fideos').amount,75);
    assert.equal(summary.batches.length,3);
});

test('elige, sugiere y recupera el ícono local de una receta', () => {
    const {recipeIcon,foodIconUrl} = require('../.pilot-test/domain/catalog/recipe-icons');
    assert.equal(recipeIcon('Lasaña de verduras').id,'pasta');
    assert.equal(recipeIcon('Pechuga de pollo').id,'chicken');
    assert.equal(recipeIcon('Sándwich de atún').id,'sandwich');
    assert.equal(recipeIcon('Receta familiar').id,'plate');
    assert.equal(recipeIcon('Fideos con boloñesa','pizza').id,'pizza');
    assert.equal(recipeIcon('Fideos con boloñesa','plate').id,'plate');
    assert.equal(recipeIcon('Fideos con boloñesa','../externo').id,'pasta');
    assert.equal(foodIconUrl('plate'),'assets/food-icons/plate.svg');
});

test('registrar una receta probada es idempotente y conserva su nota al cocinarla otra vez', () => {
    const dish = recipe();
    assert.equal(dish.cookingRecord,null);
    assert.throws(() => dish.withCookingNote('nota',false));
    const first = dish.markCooked('2026-12-05');
    assert.deepEqual(first,{firstCookedOn:'2026-12-05',note:'',weekSaver:false});
    const recorded = Dish.fromPrimitives({...dish.toPrimitives(),cookingRecord:first});
    const note = recorded.withCookingNote('  Hacer el doble de boloñesa  ',true);
    const annotated = Dish.fromPrimitives({...dish.toPrimitives(),cookingRecord:note});
    assert.deepEqual(annotated.markCooked('2026-12-06'), {
        firstCookedOn:'2026-12-05',note:'Hacer el doble de boloñesa',weekSaver:true,
    });
    assert.throws(() => annotated.withCookingNote('a'.repeat(281),false),RangeError);
    assert.equal(annotated.withCookingNote('',false).weekSaver,false);
});

test('el catálogo histórico conserva los platos sin fingir cantidades ni reemplazar recetas existentes', () => {
    const { publicCatalog, catalogRecipeForOwner } = require('../.pilot-test/domain/catalog/public-catalog');
    const catalog = publicCatalog();
    assert.equal(new Set(catalog.map(item => item.id)).size, catalog.length);
    assert.equal(new Set(catalog.map(item => item.name.toLowerCase())).size, catalog.length);
    const historical = catalog.filter(item => item.id.startsWith('historica-'));
    assert.equal(historical.length, 52);
    assert.ok(historical.every(item => !item.ingredients.length && !item.steps.length && item.servings === 1));
    const template = catalogRecipeForOwner('cuenta', 'historica-arroz-chapsui-pollo');
    assert.ok(template);
    assert.equal(template.name,'Arroz con chapsui de pollo');
    assert.equal(template.ownerId,'cuenta');
    assert.equal(template.id,'cuenta__receta_base_historica-arroz-chapsui-pollo');
    assert.deepEqual(Dish.fromPrimitives(template).ingredients,[]);
    assert.ok(catalogRecipeForOwner('cuenta','garbanzos-guisados').ingredients.length);
});
