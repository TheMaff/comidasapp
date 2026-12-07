const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const { chromium } = require('playwright');

const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = 'http://127.0.0.1:8088/v1/projects/demo-comidasapp/databases/(default)/documents';
const ROOT = resolve(__dirname,'../../dist/e2e');
const PASSWORD = 'solo-para-el-emulador-2026';
const TYPES = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'};

function server() {
    return createServer(async (req,res) => {
        try {
            const pathname = new URL(req.url,'http://localhost').pathname;
            const target = resolve(ROOT,'.'+pathname);
            if (target !== ROOT && !target.startsWith(ROOT+sep)) {res.writeHead(403).end();return;}
            const file = extname(target) ? target : resolve(ROOT,'index.html');
            const bytes = await readFile(file);
            res.writeHead(200,{'Content-Type':TYPES[extname(file)] || 'application/octet-stream'}).end(bytes);
        } catch { res.writeHead(404).end(); }
    });
}

async function register(email) {
    const response = await fetch(AUTH+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-only',{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({email,password:PASSWORD,returnSecureToken:true}),
    });
    assert.equal(response.status,200);
    return response.json();
}

async function flow(browser, base) {
    const email = 'flujo@example.test';
    const account = await register(email);
    const context = await browser.newContext({timezoneId:'America/Santiago'});
    // The test must never contact a real Firebase project.
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
        ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const runtimeErrors = [];
    page.on('pageerror',error=>runtimeErrors.push(error.message));
    page.on('console',message=>{
        if (message.type()==='error' && /NG0100|ExpressionChangedAfterItHasBeenChecked/.test(message.text())) {
            runtimeErrors.push(message.text());
        }
    });
    await page.goto(base+'/dishes');
    await page.waitForURL('**/login');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('button[type=submit]').click();
    await page.waitForURL('**/dashboard');
    await page.getByRole('heading',{name:'Inicio',exact:true}).waitFor();
    await page.getByText('Acciones Rápidas',{exact:true}).waitFor();
    const desktopNav = page.getByRole('navigation',{name:'Navegación principal'});
    await desktopNav.getByRole('link',{name:'Inicio'}).waitFor();
    assert.equal(await desktopNav.getByRole('link',{name:'Inicio'}).getAttribute('aria-current'),'page');
    const sidebar = page.locator('#desktop-sidebar');
    const startWidth = (await sidebar.boundingBox()).width;
    const collapseMenu = page.getByRole('button',{name:'Plegar menú lateral'});
    assert.equal(await collapseMenu.getAttribute('aria-expanded'),'true');
    await collapseMenu.focus();
    await page.keyboard.press('Enter');
    const expandMenu = page.getByRole('button',{name:'Expandir menú lateral'});
    assert.equal(await expandMenu.getAttribute('aria-expanded'),'false');
    assert.ok((await sidebar.boundingBox()).width < startWidth);
    const recipesLink = desktopNav.getByRole('link',{name:'Recetas'});
    assert.equal(await recipesLink.locator('span').isVisible(),false);
    assert.equal(await recipesLink.getAttribute('title'),'Recetas');
    await recipesLink.click();
    await page.waitForURL('**/dishes');
    await page.reload();
    await expandMenu.waitFor();
    assert.equal(await expandMenu.getAttribute('aria-expanded'),'false');
    await expandMenu.click();
    assert.equal(await collapseMenu.getAttribute('aria-expanded'),'true');
    await desktopNav.getByRole('link',{name:'Inicio'}).click();
    await page.getByRole('region',{name:'La mesa de hoy'}).waitFor();
    const iconIsLocal = await page.evaluate(async () => {
        const faces = await document.fonts.load('24px "Meal UI Icons"');
        const canvas = document.createElement('canvas').getContext('2d');
        canvas.font = '24px "Meal UI Icons"';
        return faces.length === 1 && canvas.measureText('event_note').width === 24;
    });
    assert.ok(iconIsLocal, 'Los íconos deben funcionar sin Google Fonts');

    await page.goto(base+'/profile');
    await page.locator('input[formcontrolname="displayName"]').waitFor();

    const addRecipe = async () => {
        await page.goto(base+'/dishes/catalogo');
        await page.getByRole('searchbox').fill('garbanzos');
        await page.getByRole('button',{name:'Agregar a Mis recetas'}).click();
    };
    await addRecipe();
    await page.getByText('Receta agregada a Mis recetas.').waitFor();
    await addRecipe();
    await page.getByText('Esta receta ya está en Mis recetas.').waitFor();
    await page.goto(base+'/dishes');
    const recipe = page.getByRole('list',{name:'Recetas',exact:true}).getByRole('listitem').filter({hasText:/Garbanzos guisados/});
    await recipe.waitFor();
    assert.equal(await page.getByRole('list',{name:'Recetas',exact:true}).getByRole('listitem').count(),1);
    await recipe.getByRole('link',{name:'Editar'}).click();
    await page.getByPlaceholder('Ej: Lentejas con chorizo').waitFor();
    await page.getByRole('button',{name:'Guardar Receta'}).click();
    await page.waitForURL('**/dishes');

    await page.goto(base+'/planner/settings');
    await page.getByRole('button',{name:'Generar Plan',exact:true}).click();
    await page.waitForURL('**/planner/calendar?**');
    const calendar = page.url();
    await page.getByText('Garbanzos guisados',{exact:true}).waitFor();
    await page.getByText('Cuánto cocinar para este calendario').click();
    await page.getByText('Garbanzos guisados: 4 porciones').waitFor();
    await page.getByRole('link',{name:'Ver ingredientes para comprar'}).click();
    await page.getByText('680 g',{exact:true}).waitFor();

    await page.goto(calendar);
    const confirm = async (action) => {
        await page.getByRole('button',{name:/Borrar calendario/}).click();
        await page.getByRole('dialog').getByRole('button',{name:action}).click();
    };
    await confirm('Cancelar');
    await page.getByText('Garbanzos guisados',{exact:true}).waitFor();
    await confirm('Borrar calendario');
    await page.waitForURL('**/planner/settings');
    await page.goto(base+'/dishes');
    await recipe.waitFor();

    // Seed the signed-in test household, then try the flow through the same
    // calendar and shopping pages the user opens.
    const fields = {members:{arrayValue:{values:['Ana','Ben','Cris','Dani'].map((name,index) => ({
        mapValue:{fields:{id:{stringValue:'member-'+index},name:{stringValue:name},birthDate:{stringValue:'2000-01-01'}}},
    }))}}};
    assert.equal((await fetch(FIRESTORE+'/users/'+account.localId,{method:'PATCH',
        headers:{authorization:'Bearer '+account.idToken,'content-type':'application/json'},
        body:JSON.stringify({fields}),
    })).status,200);
    await page.goto(base+'/dishes/catalogo');
    await page.getByRole('searchbox').fill('fideos: boloñesa');
    await page.getByRole('button',{name:'Agregar a Mis recetas'}).click();
    await page.getByText('Receta agregada a Mis recetas.').waitFor();
    await page.goto(base+'/planner/settings');
    await page.getByRole('button',{name:'Generar Plan',exact:true}).click();
    await page.waitForURL('**/planner/calendar?**');
    const openPasta = async () => {
        await page.getByText('Fideos: boloñesa o nuggets',{exact:true}).click();
        await page.waitForURL('**/planner/day/**');
        await page.getByLabel('Elegir quién almuerza y qué come').waitFor();
    };
    await openPasta();
    await page.getByLabel('Elegir quién almuerza y qué come').check();
    await page.getByLabel('Variante de Dani',{exact:true}).selectOption('simple');
    await page.getByRole('button',{name:'Confirmar Selección'}).click();
    await page.waitForURL('**/planner/calendar?**');
    await page.getByRole('link',{name:'Ver ingredientes para comprar'}).click();
    const expectAmount = async (ingredient, amount) => {
        await page.getByText(ingredient,{exact:true}).locator('..').getByText(amount,{exact:true}).waitFor();
    };
    await expectAmount('Fideos Secos','300 g');
    await expectAmount('Carne Molida','285 g');
    await expectAmount('Nuggets De Pollo','110 g');

    await page.goBack();
    await openPasta();
    assert.equal(await page.getByLabel('Variante de Dani',{exact:true}).inputValue(),'simple');
    await page.getByLabel('Variante de Cris',{exact:true}).selectOption('absent');
    await page.getByRole('button',{name:'Confirmar Selección'}).click();
    await page.waitForURL('**/planner/calendar?**');
    await page.getByRole('link',{name:'Ver ingredientes para comprar'}).click();
    await expectAmount('Fideos Secos','225 g');
    await expectAmount('Carne Molida','190 g');
    await expectAmount('Nuggets De Pollo','110 g');
    const shopping = page.url();
    await page.goto(base+'/dishes');
    await page.getByRole('list',{name:'Recetas',exact:true}).getByRole('listitem').filter({hasText:/Fideos: boloñesa o nuggets/}).getByRole('link',{name:'Editar'}).click();
    const ingredients = page.locator('[formarrayname="ingredients"]');
    await page.waitForFunction(() => Array.from(document.querySelectorAll(
        '[formarrayname="ingredients"] input[formcontrolname="name"]'
    )).some(input => input.value === 'Carne molida'));
    const meat = await ingredients.locator('input[formcontrolname="name"]').evaluateAll(inputs =>
        inputs.findIndex(input => input.value === 'Carne molida'));
    assert.ok(meat >= 0);
    await ingredients.locator('input[formcontrolname="amount"]').nth(meat).fill('100');
    await page.getByRole('button',{name:'Guardar Receta'}).click();
    await page.waitForURL('**/dishes');
    await page.goto(shopping);
    await page.getByText(/vuelve a elegir la variante en el calendario/).waitFor();
    await expectAmount('Fideos Secos','150 g');
    await expectAmount('Carne Molida','200 g');
    assert.equal(await page.getByText('Nuggets De Pollo',{exact:true}).count(),0);
    const query = new URL(shopping).search;
    await page.goto(base+'/planner/calendar'+query);
    await page.getByRole('link',{name:/Revisar Fideos: boloñesa o nuggets/}).click();
    assert.equal(await page.getByLabel('Variante de Dani',{exact:true}).inputValue(),'simple');
    assert.ok(await page.getByRole('button',{name:'Confirmar Selección'}).isDisabled());
    await page.getByLabel('Variante de Dani',{exact:true}).selectOption('regular');
    await page.getByRole('button',{name:'Confirmar Selección'}).click();
    await page.waitForURL('**/planner/calendar?**');
    await page.getByRole('link',{name:'Ver ingredientes para comprar'}).click();
    await expectAmount('Fideos Secos','225 g');
    await expectAmount('Carne Molida','300 g');
    assert.equal(await page.getByText(/vuelve a elegir la variante en el calendario/).count(),0);

    // A day with no diners must not count toward the dashboard or the shop.
    await page.goto(base+'/planner/calendar'+query);
    await openPasta();
    for (const member of ['Ana','Ben','Cris','Dani']) {
        await page.getByLabel('Variante de '+member,{exact:true}).selectOption('absent');
    }
    await page.getByRole('button',{name:'Confirmar Selección'}).click();
    await page.waitForURL('**/planner/calendar?**');
    await page.getByText('Nadie almuerza',{exact:true}).waitFor();
    await page.getByRole('link',{name:'Ver ingredientes para comprar'}).click();
    await expectAmount('Garbanzos Cocidos','680 g');
    for (const item of ['Fideos Secos','Carne Molida','Nuggets De Pollo']) {
        assert.equal(await page.getByText(item,{exact:true}).count(),0,item);
    }
    await page.goto(base+'/dashboard');
    await page.locator('li').filter({hasText:'Garbanzos guisados'}).waitFor();
    assert.equal(await page.locator('li').filter({hasText:'Fideos: boloñesa o nuggets'}).count(),0);
    const counters = page.getByText('Planificación',{exact:true}).locator('..');
    assert.match(await counters.innerText(), /\b1\s*\//);

    // Group an ingredient from two recipes through the editor. One person
    // eats pasta and the existing four garbanzo servings remain.
    const groupOnion = async name => {
        await page.goto(base+'/dishes');
        await page.getByRole('list',{name:'Recetas',exact:true}).getByRole('listitem').filter({hasText:name}).getByRole('link',{name:'Editar'}).click();
        await page.waitForFunction(() => Array.from(document.querySelectorAll(
            '[formarrayname="ingredients"] input[formcontrolname="name"]'
        )).some(input => input.value === 'Cebolla'));
        await page.getByRole('button',{name:'Agrupar ingredientes por preparación'}).click();
        await page.getByLabel('Preparación para Cebolla',{exact:true}).fill('Sofrito');
        await page.getByRole('button',{name:'Guardar Receta'}).click();
        await page.waitForURL('**/dishes');
    };
    await groupOnion(/Garbanzos guisados/);
    await groupOnion(/Fideos: boloñesa o nuggets/);
    await page.goto(base+'/planner/calendar'+query);
    await page.getByText('Nadie almuerza',{exact:true}).click();
    await page.getByLabel('Variante de Dani',{exact:true}).selectOption('regular');
    await page.getByRole('button',{name:'Confirmar Selección'}).click();
    await page.waitForURL('**/planner/calendar?**');
    await page.getByText('Cuánto cocinar para este calendario').click();
    await page.getByText('Sofrito: 5 porciones',{exact:true}).click();
    await page.getByText('165 g de Cebolla',{exact:true}).waitFor();
    const batch = page.getByText('Sofrito: 5 porciones',{exact:true}).locator('..');
    assert.match(await batch.innerText(), /\d{2}\/\d{2},\s*\d{2}\/\d{2}/);
    await page.getByRole('link',{name:'Ver ingredientes para comprar'}).click();
    await expectAmount('Cebolla','165 g');

    // Verify mobile behavior on narrow and standard phone widths after
    // completing the same desktop flow with the same generated plan.
    await page.setViewportSize({width:390,height:844});
    assert.equal(await collapseMenu.isVisible(),false);
    const nav = page.getByRole('navigation',{name:'Navegación móvil'});
    await nav.getByRole('link',{name:'Inicio'}).click();
    const table = page.getByRole('region',{name:'La mesa de hoy'});
    await table.getByRole('heading',{name:'Fideos: boloñesa o nuggets',exact:true}).waitFor();
    await table.getByRole('heading',{name:'Qué conviene adelantar'}).waitFor();
    await table.getByRole('list',{name:'Variantes de hoy'}).getByText('1 Plato tal cual').waitFor();
    await table.getByText('Ver cómo prepararlo',{exact:true}).click();
    await table.getByText(/Cuece los fideos/).waitFor();
    if (process.env.COMIDAS_DAILY_PREVIEW) await page.screenshot({path:process.env.COMIDAS_DAILY_PREVIEW});
    await table.getByRole('link',{name:'Cambiar almuerzo',exact:true}).click();
    await page.getByLabel('Variante de Dani',{exact:true}).waitFor();
    await nav.getByRole('link',{name:'Inicio'}).click();
    await table.getByRole('button',{name:'Hoy comemos fuera',exact:true}).click();
    await table.getByRole('heading',{name:'Hoy comemos fuera',exact:true}).waitFor();
    await nav.getByRole('link',{name:'Compras'}).click();
    await expectAmount('Cebolla','140 g');
    assert.equal(await page.getByText('Fideos Secos',{exact:true}).count(),0);
    await nav.getByRole('link',{name:'Inicio'}).click();
    await table.getByRole('button',{name:'Deshacer',exact:true}).click();
    await table.getByRole('heading',{name:'Fideos: boloñesa o nuggets',exact:true}).waitFor();
    await table.getByRole('list',{name:'Variantes de hoy'}).getByText('1 Plato tal cual').waitFor();
    assert.equal(await nav.getByRole('link',{name:'Inicio'}).getAttribute('aria-current'),'page');
    await nav.getByRole('link',{name:'Calendario'}).click();
    const mobileCalendar = page.getByRole('region',{name:'Calendario móvil'});
    await mobileCalendar.getByRole('heading',{name:'Vista semanal'}).waitFor();
    if (process.env.COMIDAS_MOBILE_PREVIEW) await page.screenshot({path:process.env.COMIDAS_MOBILE_PREVIEW});
    const lunchCard = mobileCalendar.getByRole('button',{name:/Fideos: boloñesa o nuggets/});
    await lunchCard.getByText('1 Plato tal cual',{exact:true}).waitFor();
    await mobileCalendar.getByRole('button',{name:'Ver mes'}).click();
    await mobileCalendar.getByRole('heading',{name:'Vista mensual'}).waitFor();
    assert.ok(await page.locator('.planner-month-mobile').first().isVisible());
    await mobileCalendar.getByRole('button',{name:'Ver semana'}).click();
    await lunchCard.click();
    await page.getByLabel('Variante de Dani',{exact:true}).waitFor();
    assert.equal(await nav.getByRole('link',{name:'Calendario'}).getAttribute('aria-current'),'page');
    await nav.getByRole('link',{name:'Recetas'}).click();
    await page.getByRole('list',{name:'Recetas',exact:true}).getByRole('listitem').filter({hasText:/Fideos: boloñesa o nuggets/}).waitFor();
    await nav.getByRole('link',{name:'Compras'}).click();
    const check = page.getByRole('checkbox',{name:'Marcar Cebolla',exact:true});
    await expectAmount('Cebolla','165 g');
    await page.getByText('165 g',{exact:true}).click();
    assert.ok(await check.isChecked());
    await page.setViewportSize({width:320,height:720});
    const widths = await page.locator('main').evaluate(el => [el.clientWidth,el.scrollWidth]);
    assert.ok(widths[1] <= widths[0] + 1, 'Compras no debe tener desplazamiento horizontal: '+widths);
    await nav.getByRole('link',{name:'Calendario'}).click();
    await mobileCalendar.getByRole('heading',{name:'Vista semanal'}).waitFor();
    await nav.getByRole('link',{name:'Recetas'}).click();
    await page.getByRole('list',{name:'Recetas',exact:true}).waitFor();
    const recipeWidths = await page.locator('main').evaluate(el => [el.clientWidth,el.scrollWidth]);
    assert.ok(recipeWidths[1] <= recipeWidths[0] + 1, 'Recetas no debe desbordar: '+recipeWidths);
    await nav.getByRole('link',{name:'Calendario'}).click();
    const navBox = await nav.boundingBox();
    assert.ok(navBox && navBox.y + navBox.height <= 721, 'La navegación debe quedar dentro de la pantalla');
    await page.setViewportSize({width:820,height:850});
    await desktopNav.getByRole('link',{name:'Calendario'}).waitFor();
    assert.equal(await desktopNav.getByRole('link',{name:'Calendario'}).getAttribute('aria-current'),'page');
    await page.setViewportSize({width:1280,height:800});
    await page.getByRole('heading',{name:/Mes:/}).first().waitFor();
    assert.equal(await nav.isVisible(),false);
    if (process.env.COMIDAS_DESKTOP_PREVIEW) {
        await desktopNav.getByRole('link',{name:'Inicio'}).click();
        await table.getByRole('heading',{name:'Fideos: boloñesa o nuggets',exact:true}).waitFor();
        await page.getByText('Acciones Rápidas',{exact:true}).waitFor();
        await table.locator('.mesa-dish-icon img').evaluate(img => img.decode());
        await page.screenshot({path:process.env.COMIDAS_DESKTOP_PREVIEW});
    }

    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/dishes/new');
    const preview = page.locator('[data-icon-preview]');
    assert.match(await preview.getAttribute('src'), /food-icons\/plate\.svg$/);
    await page.getByPlaceholder('Ej: Lentejas con chorizo').fill('Fideos con boloñesa');
    assert.match(await preview.getAttribute('src'), /food-icons\/pasta\.svg$/);
    await nav.getByRole('link',{name:'Inicio'}).click();
    const heroIcon = table.locator('.mesa-dish-icon img');
    await heroIcon.waitFor();
    assert.match(await heroIcon.getAttribute('src'), /food-icons\/pasta\.svg$/);
    await heroIcon.evaluate(img => img.decode());
    if (process.env.COMIDAS_ICON_HOME) await page.screenshot({path:process.env.COMIDAS_ICON_HOME});

    await nav.getByRole('link',{name:'Recetas'}).click();
    const pastaRow = page.getByRole('list',{name:'Recetas',exact:true}).getByRole('listitem').filter({hasText:/Fideos: boloñesa o nuggets/});
    await pastaRow.getByRole('link',{name:'Editar'}).click();
    await page.getByRole('button',{name:'Cambiar ícono',exact:true}).click();
    const picker = page.getByRole('group',{name:'Opciones de ícono'});
    const pickerLayout = await picker.locator('.meal-icon-grid').evaluate(grid => getComputedStyle(grid).display);
    assert.equal(pickerLayout,'grid');
    await picker.getByRole('button',{name:'Pollo',exact:true}).click();
    assert.match(await preview.getAttribute('src'), /food-icons\/chicken\.svg$/);
    if (process.env.COMIDAS_ICON_PICKER) {
        await page.getByRole('region',{name:'Ícono de la receta'}).scrollIntoViewIfNeeded();
        await page.getByRole('region',{name:'Ícono de la receta'}).locator('img')
            .evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
        await page.screenshot({path:process.env.COMIDAS_ICON_PICKER});
    }
    await page.getByRole('button',{name:'Guardar Receta'}).click();
    await page.waitForURL('**/dishes');
    assert.match(await pastaRow.locator('img').getAttribute('src'), /food-icons\/chicken\.svg$/);
    await nav.getByRole('link',{name:'Calendario'}).click();
    await lunchCard.waitFor();
    assert.match(await lunchCard.locator('img').getAttribute('src'), /food-icons\/chicken\.svg$/);
    await nav.getByRole('link',{name:'Inicio'}).click();
    await heroIcon.waitFor();
    assert.match(await heroIcon.getAttribute('src'), /food-icons\/chicken\.svg$/);
    await heroIcon.evaluate(img => img.decode());

    await nav.getByRole('link',{name:'Recetas'}).click();
    const recipesFilter = page.getByRole('group',{name:'Filtrar recetas'});
    await recipesFilter.getByRole('button',{name:'Probadas (0)',exact:true}).click();
    await page.getByText(/Aún no guardas recetas en Probadas/).waitFor();
    await recipesFilter.getByRole('button',{name:'Todas',exact:true}).click();
    await pastaRow.getByRole('button',{name:'Lo cociné',exact:true}).click();
    await pastaRow.getByText('Probada',{exact:true}).waitFor();
    assert.equal(await pastaRow.locator('img').evaluate(img=>getComputedStyle(img).filter),'none');
    const triedFilter = recipesFilter.getByRole('button',{name:'Probadas (1)',exact:true});
    await triedFilter.click();
    assert.equal(await triedFilter.evaluate(button => getComputedStyle(button).backgroundColor), 'rgb(53, 74, 53)');
    assert.equal(await page.getByRole('list',{name:'Recetas',exact:true}).getByRole('listitem').filter({hasText:/Garbanzos guisados/}).count(),0);
    await pastaRow.getByRole('button',{name:'Nota de cocina',exact:true}).click();
    const noteDialog = page.getByRole('dialog',{name:'Nota para la próxima'});
    await noteDialog.getByLabel('Tu nota (opcional)',{exact:true}).fill('Hacer el doble de boloñesa.');
    await noteDialog.getByRole('checkbox',{name:'Salvó la semana',exact:true}).check();
    await noteDialog.getByRole('button',{name:'Guardar nota',exact:true}).click();
    await pastaRow.getByText('Hacer el doble de boloñesa.',{exact:true}).waitFor();
    await pastaRow.getByText('Salvó la semana',{exact:true}).waitFor();

    await pastaRow.getByRole('link',{name:'Editar'}).click();
    await page.getByRole('button',{name:'Guardar Receta'}).click();
    await page.waitForURL('**/dishes');
    await recipesFilter.getByRole('button',{name:'Probadas (1)',exact:true}).click();
    await pastaRow.getByText('Hacer el doble de boloñesa.',{exact:true}).waitFor();
    await pastaRow.getByText('Salvó la semana',{exact:true}).waitFor();
    if (process.env.COMIDAS_PROBADAS_PREVIEW) {
        await pastaRow.locator('img').evaluate(img => img.decode());
        await page.locator('mat-snack-bar-container').waitFor({state:'hidden'});
        await page.screenshot({path:process.env.COMIDAS_PROBADAS_PREVIEW});
    }
    // An old menu entry can be saved verbatim, without invented groceries.
    await page.goto(base+'/dishes/catalogo');
    await page.getByRole('searchbox').fill('cazuela de pollo');
    const historical = page.getByRole('article').filter({hasText:'Cazuela de pollo'});
    await historical.getByText('Por completar',{exact:true}).waitFor();
    await historical.getByRole('button',{name:'Agregar a Mis recetas'}).click();
    await page.getByText('Receta agregada a Mis recetas.').waitFor();
    await page.goto(base+'/dishes/catalogo');
    await page.getByRole('searchbox').fill('cazuela de pollo');
    await historical.getByRole('button',{name:'Agregar a Mis recetas'}).click();
    await page.getByText('Esta receta ya está en Mis recetas.').waitFor();
    await page.goto(base+'/dishes');
    const savedHistorical = page.getByRole('list',{name:'Recetas',exact:true})
        .getByRole('listitem').filter({hasText:'Cazuela de pollo'});
    await savedHistorical.getByText('Faltan ingredientes',{exact:true}).waitFor();
    assert.equal(await savedHistorical.count(),1);
    await savedHistorical.getByRole('link',{name:'Editar'}).click();
    await page.getByText(/Esta receta todavía no tiene ingredientes/).waitFor();
    assert.equal(await page.locator('[formarrayname="ingredients"] input[formcontrolname="name"]').count(),0);

    assert.deepEqual(runtimeErrors,[]);
    await context.close();
}

async function ownerRules() {
    const owner = await register('dueno@example.test');
    const other = await register('otro@example.test');
    const headers = user => ({authorization:'Bearer '+user.idToken,'content-type':'application/json'});
    const record = user => JSON.stringify({fields:{ownerId:{stringValue:user.localId}}});
    for (const collection of ['dishes','mealPlans']) {
        const endpoint = FIRESTORE+'/'+collection;
        const url = endpoint+'/propiedad';
        const create = await fetch(endpoint+'?documentId=propiedad',{method:'POST',headers:headers(owner),body:record(owner)});
        assert.equal(create.status,200);
        for (const method of ['GET','DELETE','PATCH']) {
            const payload = method === 'PATCH' ? {body:record(other)} : {};
            assert.equal((await fetch(url,{method,headers:headers(other),...payload})).status,403);
        }
        assert.equal((await fetch(url,{method:'DELETE',headers:headers(owner)})).status,200);
    }
}

(async()=>{
    const app=server();
    await new Promise((done,fail)=>app.once('error',fail).listen(0,'127.0.0.1',done));
    let browser;
    try {
        browser=await chromium.launch({
            ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
                ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE} : {}),
        });
        await flow(browser,'http://127.0.0.1:'+app.address().port);
        await ownerRules();
        console.log('OK: flow with Firebase emulators and record ownership rules');
    } finally {
        await browser?.close();
        app.close();
    }
})().catch(error=>{console.error(error);process.exitCode=1;});
