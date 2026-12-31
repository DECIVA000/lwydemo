import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as read } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import {published} from './published.mjs';
import {render} from './render.mjs';

const text = file => read(file,'utf8');
const saved = JSON.parse(text('content/published.json'));
const assets = JSON.parse(text('asset-manifest.json'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0,10);
const next = () => ({...structuredClone(saved),updatedAt:new Date(Date.parse(saved.updatedAt)+1000).toISOString(),revision:saved.revision+'-test'});
const field = Object.keys(saved.fields).find(k=>k.startsWith('animation.') && saved.fields[k]);
const extract = html => JSON.parse(html.match(/<script id="education-edition"[^>]*>([^<]*)<\/script>/)[1]);

test('public fields survive exactly, including intentionally empty strings',()=>{
  const current=render(published({ok:true,content:saved}),text);
  const full=extract(current.documents['catheter.html']);
  const part=extract(current.documents['animation/index.html']);
  assert.deepEqual(full.content,saved);
  assert.deepEqual(full.structure,JSON.parse(text('content/structure.json')));
  assert.deepEqual(part.content.fields,Object.fromEntries(Object.entries(saved.fields).filter(([key])=>key.startsWith('animation.'))));
  assert.deepEqual(part.registry,full.registry.filter(row=>row.key.startsWith('animation.')));
  for(const [file,html] of Object.entries(current.documents)) {
    assert.equal(html,text(file));
    assert.ok(html.includes('data-version="'+current.version+'"'));
  }
});
test('same fields do not trigger releases; single change updates both entry points, reversible',()=>{
  assert.equal(published(next(),saved),saved);
  const fresh=next();
  fresh.fields[field]='test $& 1 < 2';
  const built=render(published({content:fresh,draft:{private:'not exported'}}),text);
  assert.notEqual(built.version,render(saved,text).version);
  for(const html of Object.values(built.documents)) {
    assert.equal(extract(html).content.fields[field],fresh.fields[field]);
    assert.ok(!html.includes('not exported'));
  }
  assert.deepEqual(render(saved,name=>built.documents[name]),render(saved,text));
});
test('invalid, stale, partial and unsafe publications never replace saved copy',()=>{
  for(const mutate of [x=>x.ok=false,x=>x.schemaVersion=2,x=>delete x.fields[field],
    x=>x.fields[field]=' ',x=>x.fields[field]='</script>',x=>x.fields[field]='https://example.org',
    x=>x.fields[field]='user@example.org',x=>x.fields[field]=123,x=>x.fields[field]='x'.repeat(12001),
    x=>x.fields.unknown='unreviewed',x=>x.updatedAt=saved.updatedAt,x=>x.revision=saved.revision]) {
    const value=next();value.fields[field]='changed';mutate(value);
    assert.throws(()=>published(value,saved));
  }
  assert.throws(()=>render(saved,()=>''));
  assert.throws(()=>render(saved,name=>text(name).repeat(2)));
});
test('reader bundles are hashed, without the remote loader, and model bytes round trip',()=>{
  for(const name of ['portal.bundle.js','animation/bundle.js']) {
    const path=assets[name];
    assert.ok(path.includes(digest(read(path))));
    assert.ok(!/publicContentUrl|runtime-config\.json|content\/published\.json/.test(text(path)));
  }
  const js=text(assets['animation/bundle.js']);
  const models=JSON.parse(js.match(/const packedModels=([^;]+);/)[1]);
  assert.deepEqual(Object.keys(models).sort(),['heart.glb','root.glb','skeleton.glb','skin.glb']);
  for(const [name,[gz,size]] of Object.entries(models)) {
    const raw=read('animation/assets/'+name);
    const packed=read('animation/assets/'+gz);
    assert.equal(raw.length,size);
    assert.ok(gz.includes(digest(packed)));
    assert.deepEqual(gunzipSync(packed),raw);
  }
});
test('editor preview still requires a matching token, origin and source; no public flash',async()=>{
  const {allowedPreview,createContentSession}=await import('../../'+assets['portal.bundle.js']);
  const parent={};const owner={parent,location:{origin:'https://example.invalid'}};
  const event={source:parent,origin:'https://script.googleusercontent.com',data:{type:'CONTENT_PREVIEW',token:'test',content:saved}};
  assert.ok(allowedPreview(event,'test',owner));
  assert.ok(!allowedPreview(event,'different',owner));
  assert.ok(!allowedPreview({...event,origin:'https://example.net'},'test',owner));
  assert.ok(!allowedPreview({...event,source:{}},'test',owner));
  const events=[];
  const session=createContentSession({
    previewMode:true,load:async({onBaseline})=>{const data={content:saved,source:'bundled'};onBaseline(data);return data},
    previewReady:()=>session.acceptPreview(next()),apply:r=>events.push(r.source),finish:()=>{},fail:e=>{throw e}
  });
  assert.equal(await session.start(),'preview');
  assert.deepEqual(events,['preview']);
});
