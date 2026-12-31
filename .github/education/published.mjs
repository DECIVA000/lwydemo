// The anonymous /exec endpoint is already the site's read-only publication source.
// No editor, preview message, API credentials or cookies are used here.
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const defaults = new Map(read('content/registry.json').map(row => [row.key, row.defaultValue]));
const saved = read('content/published.json');
const previous = {'site.brand':'心導管・安心指南','site.brandNote':'凌旺業醫師 衛教專區','site.homeLabel':'首頁'};

function check(ok, message) { if (!ok) throw Error(message); }
export function published(body, current=saved) {
  check(body && body.ok !== false && body.success !== false, 'Missing publication');
  const data = body.content ?? body.data ?? body;
  const {schemaVersion,revision,updatedAt,fields}=data;
  check(schemaVersion === 1 && typeof revision==='string' && /^p-[a-z0-9-]{8,80}$/i.test(revision), 'Unrecognized published revision');
  check(typeof updatedAt==='string' && Number.isFinite(Date.parse(updatedAt)), 'Missing publication date');
  check(fields && typeof fields==='object' && !Array.isArray(fields), 'Expected fields');
  for (const [key, value] of Object.entries(fields)) {
    check(defaults.has(key) && typeof value==='string' && value.length<=12000, 'Unrecognized field or invalid text');
    check(!/[\x00-\x08\x0b\x0c\x0e-\x1f]|<\s*\/?[a-z][^>]*>|https?:\/\/|[\w.-]+@[\w.-]+\.[a-z]{2,}|BEGIN PRIVATE KEY/i.test(value),'Unexpected markup or non-public input');
  }
  const normalized = {};
  for (const [key,original] of Object.entries(current.fields)) {
    check(Object.hasOwn(fields,key) && (!original.trim() || fields[key].trim()), 'Missing required copy');
  }
  for(const [key,fallback] of defaults) {
    if (Object.hasOwn(fields,key)) normalized[key]=fields[key]===previous[key]?fallback:fields[key];
  }
  const snapshot = {schemaVersion,revision,updatedAt,fields:normalized};
  if (isDeepStrictEqual(normalized, current.fields)) return current;
  check(revision!==current.revision && Date.parse(updatedAt)>Date.parse(current.updatedAt), 'Conflicting or stale publication');
  return snapshot;
}
export async function readPublic() {
  const config=read('runtime-config.json');
  check(config.cloudEnabled && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(config.publicContentUrl),'Unexpected host');
  let url=new URL(config.publicContentUrl);
  const signal=AbortSignal.timeout(25000);
  for(let hop=0;hop<3;hop++) {
    let response;
    try { response=await fetch(url,{redirect:'manual',signal,credentials:'omit',referrerPolicy:'no-referrer'}); }
    catch { throw Error('Public source unavailable'); }
    if([301,302,303,307,308].includes(response.status)) {
      const target=new URL(response.headers.get('location'),url);
      check(target.origin==='https://script.googleusercontent.com' && !target.username && !target.password, 'Unexpected redirect');
      url=target;
      continue;
    }
    check(response.ok && /^application\/json\b/i.test(response.headers.get('content-type')||''),'Expected public JSON');
    let text='';
    for await(const chunk of response.body.pipeThrough(new TextDecoderStream('utf-8',{fatal:true}))) {
      text+=chunk;check(text.length<=500000,'Too large');
    }
    let body;
    try {body=JSON.parse(text)} catch {throw Error('Invalid response')}
    return published(body);
  }
  throw Error('Too many redirects');
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const start=Date.now();
  const latest=await readPublic();
  console.log('::notice::Public publication validated. Matches the bundled fields:', latest===saved,
    'Field count:', Object.keys(latest.fields).length, 'Request time (ms):', Date.now()-start);
}
