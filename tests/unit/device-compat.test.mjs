import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {renderSize,readGamepad,AutoQuality} from '../../src/device-compat.mjs';
test('graphics budget caps quality and supports both orientations',()=>{
  for(const [w,h] of [[1366,1024],[1024,1366],[390,844],[844,390],[3840,2160]]) {
    const low=renderSize(w,h,3,'low'), high=renderSize(w,h,3,'high');
    assert.ok(low.width*low.height<=1200000);
    assert.ok(high.width*high.height<=4000000);
    assert.ok(high.width>=low.width && high.height>=low.height);
    assert.ok(high.width<=4096 && high.height<=4096);
  }
});
test('gamepads in nonzero slots, D-pad, analog triggers, disconnect and denied APIs',()=>{
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
  buttons[7].value=.8; buttons[15].pressed=true; buttons[9].pressed=true;
  const pad={connected:true,mapping:'standard',axes:[.1,0,0,0],buttons};
  const nav={getGamepads:()=>[null,{connected:false},pad]};
  const state=readGamepad(nav);
  assert.equal(state.lx,1); assert.equal(state.ly,0); assert.equal(state.fire,true); assert.equal(state.start,true);
  assert.equal(readGamepad({getGamepads(){throw Error('denied')}}),null);
  assert.equal(readGamepad({getGamepads:()=>[null]}),null);
});
test('auto graphics changes only after sustained frame measurements',()=>{
  const q=new AutoQuality(); let level='high';
  for(let i=0;i<95;i++)level=q.sample(.04,level);
  assert.equal(level,'balanced');
  for(let i=0;i<95;i++)level=q.sample(.04,level);
  assert.equal(level,'balanced');
  for(let i=0;i<260;i++)level=q.sample(.04,level);
  assert.equal(level,'low');
});
test('offline media supports Safari byte ranges and excludes APIs',async()=>{
  const listeners={};
  const full=new Response(new Uint8Array([0,1,2,3,4,5]),{headers:{'Content-Type':'audio/mpeg'}});
  const env={URL,Response,Headers,self:{registration:{scope:'https://example.test/'},location:{origin:'https://example.test'},addEventListener:(k,fn)=>listeners[k]=fn},
    caches:{open:async()=>({match:async()=>full.clone()})},fetch:()=>{throw Error('unexpected fetch')}};
  vm.createContext(env);vm.runInContext(fs.readFileSync('sw.js','utf8'),env);
  const req=(path,range)=>{let result;listeners.fetch({request:{method:'GET',url:'https://example.test'+path,headers:new Headers(range?{Range:range}:{})},respondWith:p=>result=p});return result};
  const res=await req('/audio/mysong35.mp3','bytes=1-3');
  assert.equal(res.status,206);assert.equal(res.headers.get('Content-Range'),'bytes 1-3/6');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],[1,2,3]);
  assert.equal((await req('/audio/mysong35.mp3','bytes=-2')).headers.get('Content-Range'),'bytes 4-5/6');
  assert.equal((await req('/audio/mysong35.mp3','bytes=99-')).status,416);
  assert.equal(req('/api/health'),undefined);assert.equal(req('/not-a-game-route'),undefined);
});
