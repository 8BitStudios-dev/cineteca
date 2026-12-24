// Indice Apple Originals lato raccolta. L'inclusione in Italia resta obbligatoria.
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('./apple-originals.json', import.meta.url);
export const chiave = titolo => (titolo || '').normalize('NFKD').toLowerCase()
  .replaceAll('&', 'and').replace(/[^a-z0-9]/g, '');

export function indice(xml) {
  const titoli = new Set();
  for (const [, slug] of xml.matchAll(/<loc>https:\/\/www\.apple\.com\/tv-pr\/originals\/([a-z0-9-]+)\/<\/loc>/g)) {
    if (slug !== 'filters') titoli.add(chiave(slug));
  }
  return [...titoli].sort();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const xml = process.argv[2] ? await readFile(process.argv[2], 'utf8') :
    await fetch('https://www.apple.com/tv-pr/sitemap.xml', {signal:AbortSignal.timeout(30000)})
      .then(r => { if (!r.ok) throw Error('Apple HTTP ' + r.status); return r.text(); });
  const titoli = indice(xml);
  if (titoli.length < 200) throw Error('Indice Apple incompleto, mantengo il precedente');
  await writeFile(file, JSON.stringify(titoli) + '\n');
}
