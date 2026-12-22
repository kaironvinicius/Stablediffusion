// Junta la versión de dist/ en un solo HTML que se abre con doble clic o se sube a cualquier web.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const tag = /<script type="module"[^>]*src="\.\/(assets\/[^"]+)"><\/script>/;
const [found, file] = html.match(tag) ?? [];
if (!found) throw new Error('No encuentro el script en dist/index.html');

const code = readFileSync(`dist/${file}`, 'utf8').replaceAll('</script', '<\\/script');
// En <head> como módulo: se ejecuta cuando la página ya está cargada.
const page = html.replace(found, () => `<script type="module">${code}</script>`);
mkdirSync('export', { recursive: true });
writeFileSync('export/index.html', page);
console.log('export/index.html', Math.round(page.length / 1024), 'KB');
