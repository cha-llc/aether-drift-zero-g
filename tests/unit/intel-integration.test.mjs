import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
const read=p=>fs.readFileSync(p,'utf8');
test('every new module and service-worker precache asset exists, and all menu IDs are unique',()=>{
 const html=read('index.html'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 for(const id of ['btn-intel','btn-intel-debrief','intel-debrief-summary'])assert.ok(ids.includes(id));
 const sw=read('sw.js'),assets=[...sw.match(/ASSETS\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
 for(const asset of assets)assert.ok(fs.existsSync(asset),asset);
 for(const name of ['src/player-intel.mjs','src/intel-ui.js','src/intel-ui.css','command/index.html','audio/kalidescope-p1.mp3','audio/mindfall-p4.mp3','audio/mysong35.mp3'])assert.ok(assets.includes('./'+name),name);
});
test('standard ranked submission and opt-in enhanced suppression guards are present',()=>{
 const js=read('src/game.js');assert.match(js,/const enhancedSortie = this\.intel\.run\?\.enhanced === true/);assert.match(js,/if \(!enhancedSortie\) \{\s*this\.profile\.scores\.push/);assert.match(js,/if \(!enhancedSortie && finalScore > 0/);
 assert.match(js,/this\.intel\.shot\(wpn\.id\)/);assert.match(js,/this\.intel\.hit\(b\.wpnId/);
});
test('service worker offline asset miss does not return HTML and activation preserves unrelated caches',async()=>{
 const handlers={},deleted=[];
 const ctx={self:{registration:{scope:'https://example.test/'},location:{origin:'https://example.test'},addEventListener:(n,fn)=>handlers[n]=fn,clients:{claim:async()=>{}}},URL,Response,Headers,fetch:async()=>{throw Error('offline')},caches:{keys:async()=>['aether-drift-v19','other-cache','aether-drift-device-v2','aether-drift-intel-v1'],delete:async k=>{deleted.push(k)},open:async()=>({match:async req=>req==='https://example.test/index.html'?new Response('html'):undefined})}};
 vm.runInNewContext(read('sw.js'),ctx);let p;
 handlers.activate({waitUntil:x=>p=x});await p;assert.deepEqual(deleted,['aether-drift-v19','aether-drift-intel-v1']);
 const request=(path,mode='cors')=>{let response;handlers.fetch({request:{method:'GET',url:'https://example.test'+path,mode,headers:new Headers()},respondWith:x=>response=x});return response};
 assert.equal(request('/sound.mp3'),undefined); // Unknown assets pass through, never HTML.
 assert.equal(request('/game','navigate'),undefined); // Unknown routes pass through too.
 await assert.rejects(request('/audio/kalidescope-p1.mp3'),/offline/);
 assert.equal(await(await request('/index.html','navigate')).text(),'html');
});
test('public command center references local and real files; no POST or automatic report delivery',()=>{
 const html=read('command/index.html');for(const [,ref] of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)){if(ref.startsWith('#')||ref.startsWith('http'))continue;assert.ok(fs.existsSync(path.resolve('command',ref)),ref);}
 const js=read('command/command.js');assert.doesNotMatch(js,/fetch\s*\(|XMLHttpRequest/);assert.match(js,/URL\.createObjectURL/);
});
