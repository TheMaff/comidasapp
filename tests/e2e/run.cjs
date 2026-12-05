const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');

function run(args) {
    const result = spawnSync(process.execPath,args,{cwd:root,stdio:'inherit',
        env:{...process.env,CI:'1',NG_CLI_ANALYTICS:'false'}});
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
}

run(['node_modules/@angular/cli/bin/ng.js','build','--configuration','development,emulator',
    '--output-path','dist/e2e']);
run(['tests/e2e/node_modules/firebase-tools/lib/bin/firebase.js','emulators:exec',
    '--project','demo-comidasapp','--only','auth,firestore','node tests/e2e/browser.cjs']);
