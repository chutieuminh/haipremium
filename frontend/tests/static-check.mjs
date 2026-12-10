import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';
const traverse = traverseModule.default || traverseModule;
const globals = new Set('window document navigator localStorage sessionStorage console setTimeout clearTimeout setInterval clearInterval fetch AbortSignal AbortController FormData URL URLSearchParams Intl Number Math Object Array Boolean String Date Error Map Set Promise JSON Event CustomEvent Blob File RegExp encodeURIComponent decodeURIComponent undefined Infinity NaN confirm prompt requestAnimationFrame'.split(' '));
let errors = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(file); continue; }
    if (!/\.jsx?$/.test(entry.name)) continue;
    try {
      const ast = parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
      traverse(ast, { ReferencedIdentifier(p) {
        const name = p.node.name;
        if (!p.scope.hasBinding(name) && !globals.has(name)) {
          console.error(file + ':' + p.node.loc.start.line + ' undefined identifier: ' + name);
          errors++;
        }
      } });
    } catch (error) { console.error(file + ': ' + error.message); errors++; }
  }
}
walk(fileURLToPath(new URL('../src/', import.meta.url)));
if (errors) process.exitCode = 1;
else console.log('Frontend static checks passed.');
