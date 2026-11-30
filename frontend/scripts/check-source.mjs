/** Read-only syntax, import and asset check. Run after npm install. */
import ts from 'typescript';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {dirname, extname, join, resolve} from 'node:path';
const root = resolve('src');
const extensions = ['.tsx', '.ts', '.jsx', '.js', '.css', '.json'];
const paths = [];
function visit(folder) {
  for (const item of readdirSync(folder, {withFileTypes:true})) {
    const path=join(folder,item.name);
    if (item.isDirectory()) visit(path);
    else if (/\.(ts|tsx)$/.test(path)) paths.push(path);
  }
}
visit(root);
let failures = 0;
for (const file of paths) {
  const code=readFileSync(file,'utf8');
  const sourceFile=ts.createSourceFile(file,code,ts.ScriptTarget.ES2022,true,file.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  if (sourceFile.parseDiagnostics.length) {
    failures+=sourceFile.parseDiagnostics.length;
    for (const diag of sourceFile.parseDiagnostics) console.error(`❌ ${file}: ${ts.flattenDiagnosticMessageText(diag.messageText,' ')}`);
  }
  sourceFile.forEachChild(node => {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) return;
    const target=node.moduleSpecifier.text;
    if (!target.startsWith('.')) return;
    const base=resolve(dirname(file),target);
    if (![base, ...extensions.map(extension=>base+extension),...extensions.map(extension=>join(base,'index'+extension))].some(existsSync)) {
      failures++; console.error(`❌ Missing import: ${file} → ${target}`);
    }
  });
}
for (const resource of ['public/demo-craft.mp4','public/demo-craft.jpg','public/favicon.svg','index.html','.env.example','tailwind.config.js','vite.config.ts']) {
  if (!existsSync(resource)) {failures++;console.error('❌ Missing resource:',resource);}
}
console.log(`${failures ? '❌' : '✅'} ${paths.length} TypeScript/TSX files checked · ${failures} issue(s)`);
if (failures) process.exitCode=1;
