import test from 'node:test';
import assert from 'node:assert/strict';
import {PlayerIntel,pressureFor,enemyTactics,chooseWingTarget,encounterPlan,canEnhance,operationSchedule,DEFAULT_SETTINGS} from '../../src/player-intel.mjs';
const fixed=new Date('2026-12-26T18:00:00Z');
const fixture=(settings={})=>{
 const items=new Map();const storage={getItem:k=>items.get(k)||null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
 const intel=new PlayerIntel({storage,now:()=>fixed,random:()=>.2});intel.setSettings(settings);return {intel,storage,items};
};
const player={x:0,y:0,z:0,hull:100,maxHull:100,shield:60,maxShield:60};
const enemy={type:'vanguard',hp:30,maxHp:30,speed:44,fireCd:1.5,x:8,y:2,z:-90};
const begin=(i,mode='campaign',transport='none')=>i.begin({mode,ship:'kestrel',transport});
test('standard mode is unmodified by default: no random calls, no encounters or enemy mutation',()=>{
 let n=0;const i=new PlayerIntel({random:()=>{n++;return .1}});assert.deepEqual(i.data.settings,DEFAULT_SETTINGS);begin(i);i.sector(1);
 assert.equal(n,0);for(let j=0;j<200;j++)assert.equal(i.step(.1,player,'campaign','none',false),null);
 assert.equal(i.adaptEnemy(enemy,'campaign','none'),enemy);assert.equal(i.target([enemy],player,enemy,'campaign','none'),enemy);
});
test('enhancements can only modify campaign, endless or AI-only cooperative sorties',()=>{
 assert.equal(canEnhance('daily','none'),false);assert.equal(canEnhance('bossrush','none'),false);assert.equal(canEnhance('coop','webrtc'),false);assert.equal(canEnhance('coop','net'),false);assert.equal(canEnhance('coop','tab'),false);assert.equal(canEnhance('coop','ai'),true);
 const {intel:i}=fixture({enhanced:true});begin(i,'coop','webrtc');assert.equal(i.run.enhanced,false);assert.equal(i.adaptEnemy(enemy,'coop','webrtc'),enemy);
 begin(i,'coop','ai');assert.equal(i.active('coop','ai'),true);assert.equal(i.active('coop','net'),false);
});
test('enhanced encounter fires only once per sector, never during a boss',()=>{
 const {intel:i}=fixture({enhanced:true});begin(i);let encounters=[];
 for(let j=0;j<250;j++){const x=i.step(.1,player,'campaign','none',false);if(x)encounters.push(x);}
 assert.deepEqual(encounters,['supply']);i.sector(2);for(let j=0;j<250;j++)assert.equal(i.step(.1,player,'campaign','none',true),null);
 assert.equal(i.step(.1,player,'campaign','none',false),'supply');
});
test('difficulty pressure stays finite and bounded; bosses unchanged',()=>{
 for(const hp of [0,.2,1,2])for(const hits of [0,50,1000]){const p=pressureFor({hull:hp,shield:hp,seconds:40,kills:100,shots:50,hits});assert.ok(p>=.78&&p<=1.18);}
 assert.equal(pressureFor({seconds:2}),1);const boss={...enemy,isBoss:true};assert.equal(enemyTactics(boss,1.18,1),boss);
 const altered=enemyTactics(enemy,1.18,1);assert.ok(altered.hp>enemy.hp);assert.ok(altered.intelEvasion>1);assert.equal(enemy.hp,30);
});
test('wingman selects nearby danger instead of a far boss when the player is damaged',()=>{
 const close={...enemy,z:-15,x:1},far={...enemy,isBoss:true,z:-150,x:0};assert.equal(chooseWingTarget([far,close],{...player,hull:20}),close);
 assert.equal(chooseWingTarget([{...enemy,hp:0}],player),null);
});
test('piercing projectiles count one hit but can record multiple impacts',()=>{
 const {intel:i}=fixture();begin(i);i.shot('rail');i.hit('rail',30,true);i.hit('rail',20,false);i.hit('rail',15,false);i.kill(true);i.damage(11);
 const r=i.finish({victory:true,score:1234,rings:3});assert.equal(r.shots,1);assert.equal(r.hits,1);assert.equal(r.damage,65);assert.equal(r.incoming,11);assert.equal(r.bosses,1);
 assert.equal(i.data.weapons.rail.hits,1);assert.equal(i.data.ships.kestrel.victories,1);assert.equal(i.finish({victory:true,score:1234}),null);assert.equal(i.data.total.sorties,1);
});
test('UTC daily and weekly objectives deterministic, awarded once per period',()=>{
 const {intel:i}=fixture();const ops=operationSchedule(fixed);assert.equal(ops[0].id,'day:2026-12-26');assert.equal(ops[1].id,'week:2026-12-21');
 const run=()=>{begin(i);for(let j=0;j<100;j++)i.kill(true);i.finish({victory:true,score:100,rings:20});};
 for(let j=0;j<4;j++)run();assert.ok(i.operations().every(o=>o.claimed));const points=i.data.points;run();assert.equal(i.data.points,points);
});
test('pilot state isolated, legacy/corrupt saves safely handled and export contains no existing profile token',()=>{
 const {intel:i,storage}=fixture();begin(i);i.kill();i.finish({victory:false,score:6});i.trainingScore(23);i.load('new');assert.equal(i.data.total.kills,0);assert.equal(i.data.trainingBest,0);i.load('pilot_1');assert.equal(i.data.trainingBest,23);assert.equal(i.data.total.kills,1);assert.ok(!i.export().includes('token'));
 storage.setItem('aether_drift_intel_v1:bad','bad json');i.load('bad');assert.equal(i.data.total.sorties,0);
 i.deletePilot('pilot_1');i.load('pilot_1');assert.equal(i.data.total.sorties,0);
});
test('history bounded and abandoned sorties do not award operations or mastery',()=>{
 const {intel:i}=fixture();begin(i);i.kill();i.abandon();assert.equal(i.finish({victory:true,score:1}),null);
 for(let j=0;j<45;j++){begin(i);i.finish({victory:false,score:j});}assert.equal(i.data.history.length,30);assert.equal(i.data.total.sorties,45);
});
test('sector mastery preserves fastest time and highest stars; noncampaign does not count',()=>{
 const {intel:i}=fixture();begin(i);i.clearSector(0,25,2);i.clearSector(0,35,3);assert.deepEqual(i.data.sectors[0],{clears:2,best:25,stars:3});
 begin(i,'endless');i.clearSector(0,15,3);assert.equal(i.data.sectors[0].best,25);
});
test('encounter plans bounded and have tactical variants',()=>{
 assert.equal(encounterPlan(()=>0).type,'supply');assert.equal(encounterPlan(()=>.5).type,'patrol');assert.equal(encounterPlan(()=>.99).type,'flank');assert.ok(encounterPlan(()=>.99).at<=16);
});
test('storage denial does not prevent play',()=>{
 const i=new PlayerIntel({storage:{getItem(){throw Error('denied')},setItem(){throw Error('denied')}}});begin(i);i.finish({victory:true,score:1});assert.equal(i.data.total.sorties,1);assert.equal(i.storageAvailable,false);
});
