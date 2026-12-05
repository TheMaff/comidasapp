export const FOOD_ICONS = [
    {id:'plate',name:'Plato genérico'},
    {id:'pasta',name:'Pastas'},
    {id:'rice',name:'Arroz'},
    {id:'chicken',name:'Pollo'},
    {id:'beef',name:'Carne'},
    {id:'potato',name:'Papas y puré'},
    {id:'stew',name:'Guisos'},
    {id:'salad',name:'Ensaladas'},
    {id:'pizza',name:'Pizza'},
    {id:'soup',name:'Sopas'},
    {id:'fish',name:'Pescado'},
    {id:'egg',name:'Huevos'},
    {id:'burger',name:'Hamburguesas'},
    {id:'sandwich',name:'Sándwiches'},
    {id:'vegetables',name:'Verduras'},
    {id:'dumpling',name:'Masas rellenas'},
] as const;

export type FoodIconId = typeof FOOD_ICONS[number]['id'];
const icons = new Map<string, typeof FOOD_ICONS[number]>(FOOD_ICONS.map(icon => [icon.id,icon]));

const hints: readonly [RegExp,FoodIconId][] = [
    [/\b(fideos|tallarines|pasta|espagueti|espaguetis|lasana|ravioles|ravioli|macarrones|penne)\b/,'pasta'],
    [/\b(arroz|risotto)\b/,'rice'],
    [/\b(pizza|pizzas)\b/,'pizza'],
    [/\b(hamburguesa|hamburguesas)\b/,'burger'],
    [/\b(sandwich|sandwiches|churrasco|lomito)\b/,'sandwich'],
    [/\b(ensalada|ensaladas)\b/,'salad'],
    [/\b(sopa|sopas|cazuela|cazuelas|caldo|ramen)\b/,'soup'],
    [/\b(garbanzo|garbanzos|lenteja|lentejas|poroto|porotos|guiso|guisos|estofado|carbonada|charquican)\b/,'stew'],
    [/\b(pollo|gallina|pavo|nugget|nuggets)\b/,'chicken'],
    [/\b(pescado|atun|salmon|jurel|merluza|reineta|ceviche)\b/,'fish'],
    [/\b(carne|posta|bistec|vacuno|asado|asada)\b/,'beef'],
    [/\b(huevo|huevos|omelette)\b/,'egg'],
    [/\b(papa|papas|pure)\b/,'potato'],
    [/\b(brocoli|verdura|verduras|coliflor)\b/,'vegetables'],
    [/\b(empanada|empanadas|dumpling|dumplings)\b/,'dumpling'],
];

export function knownFoodIcon(id: unknown): FoodIconId | null {
    return typeof id === 'string' ? icons.get(id)?.id ?? null : null;
}

export function recipeIcon(name?: string | null, chosen?: string | null) {
    const words = (name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const id = knownFoodIcon(chosen) ?? hints.find(([pattern]) => pattern.test(words))?.[1] ?? 'plate';
    return icons.get(id)!;
}

export function foodIconUrl(id: FoodIconId): string {
    return 'assets/food-icons/' + id + '.svg';
}
