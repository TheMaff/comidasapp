import { starterCatalog } from './starter-recipes';
import { historicalRecipes } from './historical-recipes';
import type { Ingredient } from '../value-objects/ingredient';

const g = (name:string, amount:number): Ingredient => ({name,amount,unit:'g'});
const ml = (name:string, amount:number): Ingredient => ({name,amount,unit:'ml'});
interface GeneralRecipe {
    id:string; name:string; tags:string[]; steps:string[];
    ingredients: Ingredient[];
}
const more:GeneralRecipe[] = [
    {id:'garbanzos-guisados',name:'Garbanzos guisados',tags:['proteína: legumbres'],ingredients:[g('Garbanzos cocidos',170),g('Zanahoria',45),g('Cebolla',35),g('Tomate triturado',95)],steps:['Sofríe la cebolla y la zanahoria.','Agrega el tomate y los garbanzos y cocina hasta que el guiso esté a tu gusto.']},
    {id:'lentejas-arroz',name:'Lentejas con arroz',tags:['acompañamiento: arroz','proteína: legumbres'],ingredients:[g('Lentejas cocidas',150),g('Arroz seco',35),g('Zanahoria',50),g('Cebolla',30)],steps:['Sofríe la cebolla y la zanahoria.','Cocina el arroz, agrega las lentejas y mezcla con el sofrito.']},
    {id:'tortilla-papas',name:'Tortilla de papas',tags:['acompañamiento: papas','proteína: huevo','huevo'],ingredients:[g('Papas',170),{name:'Huevos',amount:2,unit:'unit'},g('Cebolla',30),ml('Aceite',5)],steps:['Cocina las papas cortadas con la cebolla.','Mezcla con huevo batido y cocina la tortilla hasta que el huevo cuaje por completo.']},
    {id:'quinoa-verduras',name:'Quínoa con verduras',tags:['acompañamiento: quínoa'],ingredients:[g('Quínoa seca',65),g('Zapallo italiano',100),g('Zanahoria',50),g('Cebolla',25)],steps:['Enjuaga y cocina la quínoa según el envase.','Saltea las verduras y mézclalas con la quínoa.']},
    {id:'pescado-papas',name:'Pescado al horno con papas',tags:['acompañamiento: papas','proteína: pescado','pescado'],ingredients:[g('Filete de pescado',140),g('Papas',160),ml('Jugo de limón',8),g('Tomate fresco',65)],steps:['Cocina las papas en rodajas.','Aliña el pescado con limón y hornéalo hasta que esté completamente cocido. Sirve con tomate.']},
    {id:'pollo-verduras',name:'Pollo salteado con verduras',tags:['proteína: pollo'],ingredients:[g('Pechuga de pollo deshuesada',130),g('Pimentón',55),g('Brócoli',75),g('Zanahoria',45)],steps:['Corta el pollo y las verduras.','Saltea el pollo hasta cocerlo por completo y añade las verduras hasta que estén a tu gusto.']},
    {id:'pasta-tomate',name:'Pasta con salsa de tomate',tags:['acompañamiento: pasta','trigo','gluten'],ingredients:[g('Fideos secos',80),g('Tomate triturado',130),g('Cebolla',35),g('Orégano',1)],steps:['Cuece la pasta según el envase.','Sofríe la cebolla, añade el tomate y el orégano y sirve con los fideos.']},
];

export function publicCatalog() {
    const bases = starterCatalog('').map(({id,ownerId, ...recipe}) => ({ ...recipe, id:id.replace('__receta_base_', '') }));
    const complete = [...bases, ...more.map(recipe => ({...recipe, servings:1}))];
    const references: (GeneralRecipe & { servings: number })[] = historicalRecipes.map(([id, name]) => ({
        id: 'historica-' + id, name, servings: 1, ingredients: [], steps: [], tags: [],
    }));
    return [...complete, ...references];
}
export function catalogRecipeForOwner(ownerId:string, key:string) {
    const recipe = publicCatalog().find(item => item.id === key);
    return recipe ? { ...recipe, id: ownerId + '__receta_base_' + key, ownerId } : undefined;
}
