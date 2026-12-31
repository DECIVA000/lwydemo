// Build the two independent entry points from one verified, public edition.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { published, readPublic } from './published.mjs';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const current = read('content/published.json');
const registry = read('content/registry.json').map(({key, defaultValue}) => ({key,defaultValue}));
const structure = read('content/structure.json');
const marker = /<script id="education-edition" type="application\/json" data-version="[a-f0-9]*">[^<]*<\/script>/g;
const animation = key => key.startsWith('animation.');

export function render(content, template) {
  const full = {content, registry, structure};
  const version = createHash('sha256').update(JSON.stringify(full)).digest('hex').slice(0,16);
  const player = {
    content: {...content,fields:Object.fromEntries(Object.entries(content.fields).filter(([key])=>animation(key)))},
    registry:registry.filter(({key})=>animation(key))
  };
  const documents = {};
  for (const [file,data] of [['catheter.html',full],['animation/index.html',player]]) {
    const html = template(file);
    if (html.match(marker)?.length !== 1) throw Error('Missing or duplicate edition block: '+file);
    const safe = JSON.stringify(data).replaceAll('<','\\u003c');
    documents[file] = html.replace(marker, () => '<script id="education-edition" type="application/json" data-version="'+version+'">'+safe+'</script>');
  }
  return {documents,version};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const mode = process.argv[2] || '--build';
  if (!['--check','--sync','--build'].includes(mode)) throw Error('Unknown operation');
  const latest = mode === '--sync' ? await readPublic() : published(current);
  const template = file => readFileSync(file,'utf8');
  const {documents,version} = render(latest,template);
  if (mode === '--sync' && current !== latest) {
    documents['content/published.json'] = JSON.stringify(latest,null,2)+'\n';
  }
  for (const [file,text] of Object.entries(documents)) {
    if (text===template(file)) continue;
    if (mode==='--check') throw Error('Stale education edition: '+file);
    writeFileSync(file,text);
  }
  console.log('::notice::Education edition',version,mode,'fields',Object.keys(latest.fields).length);
}
