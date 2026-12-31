// Public production smoke test only. Compare served bytes with the release,
// including the old QR destination. Never follows redirects or logs page data.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const digest = data => createHash('sha256').update(data).digest('hex');
const text = name => readFileSync(name,'utf8');
const manifest = JSON.parse(text('asset-manifest.json'));
const models = JSON.parse(text(manifest['animation/bundle.js']).match(/const packedModels=([^;]+);/)[1]);
const paths = ['','guide/','catheter.html','animation/','assets/home-qr-drlwy.png',
  manifest['portal.bundle.js'],manifest['animation/bundle.js'],manifest['stress-component.js'],
  ...Object.values(models).map(([name])=>'animation/assets/'+name)];
for (const path of paths) {
  const file=path.endsWith('/') || !path ? path+'index.html' : path;
  const expected=digest(readFileSync(file));
  const start=Date.now();
  const reply = await fetch('https://demo.drlwy.com/'+path,{redirect:'error',signal:AbortSignal.timeout(18000)});
  assert.equal(reply.status,200,file);
  const bytes=await reply.arrayBuffer();
  assert.equal(digest(new Uint8Array(bytes)), expected, file+' does not yet match this release');
  console.log('::notice::Live HTTPS verified',file,bytes.byteLength,'bytes',Date.now()-start,'ms');
}
