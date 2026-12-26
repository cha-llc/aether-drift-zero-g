/** Aether Drift Player Intelligence — optional gameplay director, local-only telemetry.
 * No network requests; no alterations to standard or live multiplayer gameplay.
 */
export const INTEL_VERSION = 1;
export const DEFAULT_SETTINGS = Object.freeze({ enhanced: false, handedness: 'right', controlSize: 'normal', contrast: false, reducedMotion: false, cinematic: false });
const PREFIX = 'aether_drift_intel_v1:';
const MAX_HISTORY = 30;
const WEAPONS = ['twin','spread','rail','nova','arc','vortex'];
const SHIPS = ['kestrel','bastion','phantom','eclipse'];
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const number = (v, max=1e9) => Number.isFinite(v) ? clamp(v,0,max) : 0;
const zeroStats = () => ({ sorties:0, victories:0, kills:0, bosses:0, seconds:0, shots:0, hits:0, damage:0, incoming:0, rings:0 });
const defaultRecord = () => ({ version:INTEL_VERSION, settings:{...DEFAULT_SETTINGS}, total:zeroStats(), ships:{}, weapons:{}, history:[], sectors:{}, operations:{}, badges:[], points:0, trainingBest:0 });
const safeStats = x => Object.fromEntries(Object.keys(zeroStats()).map(k=>[k,number(x?.[k])]));
const safeSettings = x => ({ enhanced:x?.enhanced===true, handedness:x?.handedness==='left'?'left':'right', controlSize:x?.controlSize==='large'?'large':'normal', contrast:x?.contrast===true, reducedMotion:x?.reducedMotion===true, cinematic:x?.cinematic===true });
const knownObject = (raw, keys, transform) => Object.fromEntries(keys.filter(k=>raw?.[k] && typeof raw[k]==='object').map(k=>[k,transform(raw[k])]));
const safeRecord = raw => {
  const d=defaultRecord(); if (!raw || raw.version!==1) return d;
  d.settings=safeSettings(raw.settings); d.total=safeStats(raw.total);
  d.ships=knownObject(raw.ships,SHIPS,safeStats); d.weapons=knownObject(raw.weapons,WEAPONS,safeStats);
  d.history=Array.isArray(raw.history)?raw.history.slice(0,MAX_HISTORY).filter(x=>x && typeof x==='object').map(x=>({
    date:typeof x.date==='string'?x.date.slice(0,30):'', ship:SHIPS.includes(x.ship)?x.ship:'kestrel', mode:['campaign','daily','endless','bossrush','coop'].includes(x.mode)?x.mode:'campaign',
    enhanced:x.enhanced===true, score:number(x.score), victory:x.victory===true, ...safeStats(x)
  })):[];
  d.sectors=knownObject(raw.sectors,Array.from({length:12},(_,i)=>String(i)),x=>({ clears:number(x.clears), best: number(x.best), stars:clamp(number(x.stars),0,3) }));
  for (const [k,v] of Object.entries(raw.operations||{}).slice(-10)) if (/^(day|week):\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v==='object') d.operations[k]={progress:number(v.progress),claimed:v.claimed===true};
  d.badges=Array.isArray(raw.badges)?raw.badges.filter(x=>BADGES.some(b=>b.id===x)):[]; d.points=number(raw.points); d.trainingBest=number(raw.trainingBest,10000); return d;
};
export function operationSchedule(now = new Date()) {
  const date = new Date(now); const day = date.toISOString().slice(0,10);
  const monday = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()-(date.getUTCDay()+6)%7));
  const n = Math.floor(date.getTime()/86400000); const w=Math.floor(monday.getTime()/604800000);
  const daily=[['kills',15,'Eliminate 15 hostiles'],['rings',3,'Pass 3 warp rings'],['bosses',1,'Defeat 1 boss'],['sorties',2,'Complete 2 sorties']];
  const weekly=[['victories',3,'Win 3 sorties'],['kills',90,'Eliminate 90 hostiles'],['bosses',8,'Defeat 8 bosses'],['rings',15,'Pass 15 warp rings']];
  const make=(scope,id,t,points)=>({ id:scope+':'+id,scope,metric:t[0],goal:t[1],title:t[2],points });
  return [make('day',day,daily[(n%4+4)%4],100),make('week',monday.toISOString().slice(0,10),weekly[(w%4+4)%4],350)];
}
export const BADGES=Object.freeze([
  {id:'first_sortie',title:'Flight Certified',description:'Complete your first sortie.',test:t=>t.sorties>=1},
  {id:'centurion',title:'Centurion',description:'Eliminate 100 hostiles.',test:t=>t.kills>=100},
  {id:'boss_hunter',title:'Relay Hunter',description:'Defeat 12 bosses.',test:t=>t.bosses>=12},
  {id:'ring_rider',title:'Ring Navigator',description:'Pass 25 warp rings.',test:t=>t.rings>=25},
  {id:'veteran',title:'Veteran Pilot',description:'Complete 10 sorties.',test:t=>t.sorties>=10},
  {id:'ace',title:'Precision Ace',description:'Land 200 of at least 300 primary projectiles with at least 65% hit rate.',test:t=>t.hits>=200&&t.shots>=300&&t.hits/t.shots>=.65}
]);
export function pressureFor({hull=1,shield=1,shots=0,hits=0,kills=0,seconds=0}={}) {
  if(seconds<12) return 1;
  const rate=shots>=12?clamp(hits/shots,0,1):.5;
  const survival=clamp(hull,0,1)*.7+clamp(shield,0,1)*.3;
  const skill=clamp(kills/Math.max(1,seconds)*4,0,1);
  return clamp(1+(survival-.65)*.28+(rate-.5)*.15+(skill-.5)*.1,.78,1.18);
}
export function enemyTactics(enemy,pressure,dominantShare=0) {
  if(!enemy || enemy.isBoss) return enemy;
  const scale=clamp(pressure,.78,1.18);
  return {...enemy,hp:Math.max(1,Math.round(enemy.hp*scale)),maxHp:Math.max(1,Math.round(enemy.maxHp*scale)),speed:enemy.speed*clamp(1+(scale-1)*.55,.88,1.12),
    fireCd:enemy.fireCd/clamp(scale,.85,1.12), intelEvasion:enemy.type==='vanguard'?clamp(1+(dominantShare>.75?.22:0)*Math.max(0,(scale-.9)/.28),1,1.22):1};
}
export function chooseWingTarget(enemies, player, focus=null) {
  const candidates=enemies.filter(e=>e && e.hp>0 && e.z< -3 && e.z> -320);
  if(!candidates.length) return null;
  const stressed=player.hull/Math.max(1,player.maxHull)<.45;
  const cost=e=>Math.hypot(e.x-player.x,e.y-player.y)*.7+Math.abs(e.z-player.z)*.35+(e.isBoss?(stressed?35:-20):0)+(focus===e?-18:0)+(stressed&&e.z> -70?-45:0);
  return candidates.reduce((a,b)=>cost(a)<=cost(b)?a:b);
}
export function encounterPlan(random=Math.random) {
  const n=clamp(random(),0,.99999);
  return { at:8+Math.floor(n*9), type:n<.38?'supply':n<.75?'patrol':'flank' };
}
export function canEnhance(mode,transport) {
  return mode==='campaign'||mode==='endless'||(mode==='coop'&&transport==='ai');
}
export class PlayerIntel {
  constructor({storage=null, pilotId='pilot_1', now=()=>new Date(), random=Math.random}={}) {
    this.storage=storage; this.now=now; this.random=random; this.run=null; this.last=null; this.storageAvailable=true;
    this.load(pilotId);
  }
  load(pilotId) {
    this.pilotId=String(pilotId||'pilot_1').slice(0,80); this.storageAvailable=!!this.storage;
    try { this.data=safeRecord(JSON.parse(this.storage?.getItem(PREFIX+this.pilotId)||'null')); } catch { this.data=defaultRecord(); this.storageAvailable=false; }
    this.run=null; this.last=null; return this.data;
  }
  save() { try { if(!this.storage) return false; this.storage.setItem(PREFIX+this.pilotId,JSON.stringify(this.data)); return true; } catch { this.storageAvailable=false; return false; } }
  setSettings(patch) { this.data.settings=safeSettings({...this.data.settings,...patch}); this.save(); return this.data.settings; }
  begin({mode,ship,transport,sector=0}) {
    this.run={...zeroStats(),mode,ship:SHIPS.includes(ship)?ship:'kestrel',enhanced:this.data.settings.enhanced&&canEnhance(mode,transport),modified:false,
      weapons:{}, sector, sectorSeconds:0, encounter:this.data.settings.enhanced&&canEnhance(mode,transport)?encounterPlan(this.random):{at:Infinity,type:null}, encounterDone:false, finalized:false, pressure:1};
    this.last=null; return this.run;
  }
  active(mode,transport) { return !!this.run?.enhanced && !this.run.finalized && canEnhance(mode,transport); }
  sector(index) { if(!this.run||this.run.finalized)return;this.run.sector=index;this.run.sectorSeconds=0;this.run.encounter=this.run.enhanced?encounterPlan(this.random):{at:Infinity,type:null};this.run.encounterDone=false; }
  step(dt, player, mode, transport, bossActive) {
    const r=this.run;if(!r||r.finalized)return null;
    const t=clamp(number(dt),0,.1);r.seconds+=t;r.sectorSeconds+=t;
    if(!this.active(mode,transport))return null;
    const target=pressureFor({...r,hull:player.hull/Math.max(1,player.maxHull),shield:player.shield/Math.max(1,player.maxShield)});
    r.pressure+=clamp(target-r.pressure,-t*.04,t*.04);
    if(mode==='coop'||bossActive||r.encounterDone||r.sectorSeconds<r.encounter.at)return null;
    r.encounterDone=true;r.modified=true; return r.encounter.type;
  }
  adaptEnemy(enemy,mode,transport) {
    if(!this.active(mode,transport)||mode==='coop'||enemy.isBoss)return enemy;
    const r=this.run; const shots=Object.values(r.weapons).map(w=>w.shots); const share=r.shots>15?Math.max(0,...shots)/r.shots:0;
    r.modified=true;return enemyTactics(enemy,r.pressure,share);
  }
  target(enemies,player,fallback,mode,transport,focus=null) {
    if(!this.active(mode,transport))return fallback;
    const target=chooseWingTarget(enemies,player,focus)||fallback;
    if(target!==fallback)this.run.modified=true;return target;
  }
  shot(weapon) {
    const r=this.run;if(!r||r.finalized||!WEAPONS.includes(weapon))return;
    r.shots++;(r.weapons[weapon]??=zeroStats()).shots++;
  }
  hit(weapon, dmg, firstHit=true) {
    const r=this.run;if(!r||r.finalized||!WEAPONS.includes(weapon))return;
    const w=r.weapons[weapon]??=zeroStats();
    if(firstHit){r.hits=Math.min(r.shots,r.hits+1);w.hits=Math.min(w.shots,w.hits+1);}
    const val=number(dmg,1e5);r.damage+=val;w.damage+=val;
  }
  kill(boss=false) { if(this.run&&!this.run.finalized){this.run.kills++;if(boss)this.run.bosses++;} }
  damage(amount){if(this.run&&!this.run.finalized)this.run.incoming+=number(amount,1e5);}
  clearSector(index,seconds,stars) {
    if(!this.run||this.run.finalized||this.run.mode!=='campaign'||index<0||index>11)return;
    const s=this.data.sectors[index]??{clears:0,best:0,stars:0};const time=Math.max(1,number(seconds));
    this.data.sectors[index]={clears:s.clears+1,best:s.best?Math.min(s.best,time):time,stars:Math.max(s.stars,clamp(number(stars),0,3))};this.save();
  }
  finish({victory,score,rings=0}) {
    const r=this.run;if(!r||r.finalized)return null;r.finalized=true;
    r.sorties=1;r.victories=victory?1:0;r.rings=number(rings);const stats=safeStats(r);
    const add=(target,delta)=>{for(const k of Object.keys(zeroStats()))target[k]=number((target[k]||0)+(delta[k]||0));};
    add(this.data.total,stats);add(this.data.ships[r.ship]??=zeroStats(),stats);
    for(const [id,w] of Object.entries(r.weapons))add(this.data.weapons[id]??=zeroStats(),w);
    const earned=[];const now=this.now();
    for(const op of operationSchedule(now)){
      const o=this.data.operations[op.id]??={progress:0,claimed:false};
      o.progress=Math.min(op.goal,o.progress+(stats[op.metric]||0));
      if(!o.claimed&&o.progress>=op.goal){o.claimed=true;this.data.points+=op.points;earned.push(op.title);}
    }
    const newBadges=[];for(const b of BADGES)if(b.test(this.data.total)&&!this.data.badges.includes(b.id)){this.data.badges.push(b.id);newBadges.push(b.title);}
    this.last={...stats,date:now.toISOString(),ship:r.ship,mode:r.mode,enhanced:r.enhanced,score:number(score),victory:!!victory,earned,newBadges};
    this.data.history.unshift(this.last);this.data.history=this.data.history.slice(0,MAX_HISTORY);
    this.data.operations=Object.fromEntries(Object.entries(this.data.operations).slice(-10));this.save();return this.last;
  }
  deletePilot(id){try{this.storage?.removeItem(PREFIX+String(id).slice(0,80));}catch{}}
  abandon(){this.run=null;}
  trainingScore(score){this.data.trainingBest=Math.max(this.data.trainingBest,number(score,10000));this.save();}
  operations(){return operationSchedule(this.now()).map(op=>({...op,progress:this.data.operations[op.id]?.progress||0,claimed:this.data.operations[op.id]?.claimed===true}));}
  export(){return JSON.stringify(this.data,null,2);}
}
