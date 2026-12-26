import { BADGES } from './player-intel.mjs';

const make=(tag,text='',cls='')=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const add=(parent,...children)=>{parent.append(...children);return parent;};
const button=(text,cb,cls='intel-btn')=>{const b=make('button',text,cls);b.type='button';b.addEventListener('click',cb);return b;};
const fmt=(x)=>Math.round(x||0).toLocaleString();
const pct=(h,s)=>s?Math.round(h/s*100)+'%':'—';
const metric=(title,value)=>add(make('div','','intel-metric'),make('span',title),make('strong',value));
const heading=(text)=>make('h3',text);
const description=(text)=>make('p',text,'intel-muted');
const human=id=>String(id||'').replaceAll('_',' ').toUpperCase();
function table(headers,rows){
  const wrap=make('div','','intel-table-wrap'),t=make('table'),thead=make('thead'),tr=make('tr');
  headers.forEach(h=>add(tr,make('th',h)));add(thead,tr);add(t,thead);const body=make('tbody');
  rows.forEach(row=>{const r=make('tr');row.forEach(cell=>add(r,make('td',String(cell))));add(body,r);});add(t,body);return add(wrap,t);
}
export function createIntelUI(intel, game, catalog) {
  const dialog=make('dialog','','intel-dialog');dialog.id='intel-console';dialog.setAttribute('aria-labelledby','intel-title');
  const title=make('h2','PILOT INTELLIGENCE');title.id='intel-title';
  const head=add(make('div','','intel-head'),add(make('div'),make('span','HELIOS COMMAND','intel-kicker'),title),button('CLOSE',close));
  const tabs=make('nav','','intel-tabs');tabs.setAttribute('aria-label','Intel sections');
  const body=make('div','','intel-body');add(dialog,head,tabs,body);document.body.append(dialog);
  let active='career',timer=null,training=null,previousFocus=null;
  const navs=[['career','Career'],['operations','Operations'],['lab','Flight lab'],['settings','Flight settings'],['archive','Archive']];
  const navButtons=navs.map(([key,label])=>{const b=button(label,()=>{active=key;render();},'intel-tab');b.dataset.page=key;add(tabs,b);return b;});
  const launch=document.getElementById('btn-intel');
  launch?.addEventListener('click',()=>open('career'));
  document.getElementById('btn-intel-debrief')?.addEventListener('click',()=>open('career'));
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();close();});
  dialog.addEventListener('close',()=>{stopTraining();previousFocus?.focus();});
  function open(page){
    if(!['hangar','debrief'].includes(game.state))return;
    previousFocus=document.activeElement;active=page;render();dialog.showModal();
  }
  function close(){stopTraining();if(dialog.open)dialog.close();}
  function stopTraining(){if(timer!==null)clearInterval(timer);timer=null;training=null;}
  function applySettings(){
    const s=intel.data.settings;const root=game.shell;
    root.dataset.intelHand=s.handedness;root.dataset.intelSize=s.controlSize;
    root.dataset.intelContrast=String(s.contrast);root.dataset.intelReduce=String(s.reducedMotion);
    dialog.dataset.intelContrast=String(s.contrast);
  }
  function render(){
    stopTraining();body.replaceChildren();navButtons.forEach(b=>b.setAttribute('aria-current',b.dataset.page===active?'page':'false'));
    const d=intel.data;
    if(!intel.storageAvailable)add(body,description('Storage unavailable. Intelligence progress will not persist after reload.'));
    if(active==='career'){
      const t=d.total;add(body,heading('Flight career — '+(game._getActivePilot()?.callsign||'PILOT')),
        add(make('div','','intel-grid'),metric('Sorties',fmt(t.sorties)),metric('Victories',fmt(t.victories)),metric('Hostiles cleared',fmt(t.kills)),metric('Primary projectile hit rate',pct(t.hits,t.shots)),metric('Intelligence points',fmt(d.points)),metric('Flight time',fmt(t.seconds/60)+' min')));
      const latest=intel.last||d.history[0];if(latest)add(body,heading('Last sortie'),description((latest.victory?'Victory':'Sortie ended')+' · '+human(latest.mode)+(latest.enhanced?' · Enhanced (unranked)':' · Standard')),
        add(make('div','','intel-grid'),metric('Score',fmt(latest.score)),metric('Projectiles hitting hostiles',pct(latest.hits,latest.shots)),metric('Primary damage',fmt(latest.damage)),metric('Damage received',fmt(latest.incoming)),metric('Bosses',fmt(latest.bosses)),metric('Warp rings',fmt(latest.rings))));
      add(body,heading('Campaign progress'),description('Stars and best time use the existing game save; Intel clears count completed campaign sectors.'));
      const progress=make('div','','intel-sectors');catalog.sectors.forEach((s,i)=>{
        const original=game.profile.sectorStats?.[i];const e=d.sectors[i];const star=Math.max(original?.stars||0,e?.stars||0);
        const card=add(make('div','','intel-sector'),make('strong',s.name),make('span','★'.repeat(star)+'☆'.repeat(3-star)),make('small',original?.bestTime||e?.best?fmt(Math.min(original?.bestTime||Infinity,e?.best||Infinity))+'s best':'Not cleared'));add(progress,card);
      });add(body,progress,heading('Ship mastery'),table(['Ship','Sorties','Wins','Primary hits'],Object.entries(catalog.ships).map(([id,s])=>[s.name,fmt(d.ships[id]?.sorties),fmt(d.ships[id]?.victories),pct(d.ships[id]?.hits,d.ships[id]?.shots)])),
        heading('Weapon proficiency'),table(['Weapon','Projectiles','Hit rate','Primary damage'],Object.entries(catalog.weapons).map(([id,w])=>[w.name,fmt(d.weapons[id]?.shots),pct(d.weapons[id]?.hits,d.weapons[id]?.shots),fmt(d.weapons[id]?.damage)])));
      add(body,heading('Career distinctions'),...BADGES.map(b=>add(make('div','','intel-row'),make('strong',(d.badges.includes(b.id)?'✓ ':'○ ')+b.title),make('small',b.description))));
      if(d.history.length)add(body,heading('Recent sorties'),table(['Date','Mode','Result','Score'],d.history.slice(0,10).map(r=>[r.date.slice(0,10),human(r.mode)+(r.enhanced?' *':''),r.victory?'Victory':'Ended',fmt(r.score)])));
    }
    if(active==='operations'){
      add(body,heading('Daily & weekly operations'),description('UTC-based operations count completed sorties; Intel points are separate from Salvage Credits and global leaderboard scores.'));
      for(const op of intel.operations()){
        const bar=make('progress');bar.max=op.goal;bar.value=op.progress;bar.setAttribute('aria-label',op.title);
        add(body,add(make('article','','intel-operation'),make('span',human(op.scope),'intel-kicker'),heading(op.title),bar,make('p',fmt(op.progress)+' / '+fmt(op.goal)+' · '+(op.claimed?'✓ Reward collected':op.points+' Intel points'))));
      }
      add(body,heading('Enhanced sorties'),description('Opt-in patrol intelligence changes regular enemy pressure, evasion and encounters. Campaign / Endless and AI-only Co-Op are eligible. No online-ranked score is submitted for enhanced sorties.'));
      const tgl=make('label','','intel-setting');const input=make('input');input.type='checkbox';input.checked=d.settings.enhanced;input.addEventListener('change',()=>{intel.setSettings({enhanced:input.checked});applySettings();});add(tgl,input,make('span','Enable enhanced gameplay for the next eligible sortie'));add(body,tgl);
    }
    if(active==='lab'){
      add(body,heading('Target acquisition simulator'),description('Practice tapping or clicking targets. Keyboard: use the arrow keys or Tab to select a target, then Enter / Space. No credits, rankings or campaign progress are changed.'));
      add(body,metric('Best practice score',fmt(d.trainingBest)));
      const status=make('p','Ready for a 20-second drill.','intel-drill-status');status.setAttribute('role','status');
      const board=make('div','','intel-drill-board');const start=button('START DRILL',()=>{
        stopTraining();training={hits:0,misses:0,remaining:20,target:0};
        const cells=[...board.children];const selectTarget=()=>{if(!training)return;const old=training.target;training.target=(old+1+Math.floor(Math.random()*8))%9;cells.forEach((c,i)=>{c.classList.toggle('target',i===training.target);c.setAttribute('aria-label',i===training.target?'Active target '+(i+1):'Empty position '+(i+1));});};
        const update=()=>{if(training)status.textContent=training.remaining+'s · '+training.hits+' hits · '+training.misses+' misses';};
        selectTarget();update();start.disabled=true;timer=setInterval(()=>{if(!training)return;training.remaining--;if(training.remaining<=0){const score=Math.max(0,training.hits*10-training.misses*3);intel.trainingScore(score);stopTraining();cells.forEach(c=>c.classList.remove('target'));status.textContent='Drill complete · '+score+' points · Personal best '+intel.data.trainingBest;start.disabled=false;return;}update();},1000);
        board.onclick=e=>{const cell=e.target.closest('[data-cell]');if(!training||!cell)return;if(Number(cell.dataset.cell)===training.target){training.hits++;selectTarget();}else training.misses++;update();};
      });
      for(let i=0;i<9;i++){const b=make('button',String(i+1),'intel-target');b.type='button';b.dataset.cell=i;b.setAttribute('aria-label','Target position '+(i+1));add(board,b);}
      board.addEventListener('keydown',e=>{const i=Number(e.target.dataset.cell);if(!Number.isInteger(i))return;const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3}[e.key];if(step!==undefined){e.preventDefault();board.children[(i+step+9)%9].focus();}});
      add(body,status,board,start,heading('Flight equipment comparison'),description('Base specifications, before upgrades or special modifiers.'),table(['Ship','Speed','Hull','Shield','Missiles'],Object.values(catalog.ships).map(s=>[s.name,s.speed,s.maxHull,s.maxShield,s.missiles])),
        table(['Weapon','Damage / projectile','Interval (s)','Projectile speed','Pierces'],Object.values(catalog.weapons).map(w=>[w.name,w.dmg,w.rate,w.spd,w.pierce?'Yes':'No'])));
    }
    if(active==='settings'){
      add(body,heading('Accessibility and controls'),description('These optional local settings supplement the existing Options menu; they do not replace your sensitivity, audio, graphics or auto-fire preferences.'));
      const select=(label,key,choices)=>{const l=make('label','','intel-setting');const s=make('select');choices.forEach(([value,title])=>{const o=make('option',title);o.value=value;add(s,o);});s.value=d.settings[key];s.addEventListener('change',()=>{intel.setSettings({[key]:s.value});applySettings();});add(body,add(l,make('span',label),s));};
      const check=(label,key)=>{const l=make('label','','intel-setting');const i=make('input');i.type='checkbox';i.checked=d.settings[key];i.addEventListener('change',()=>{intel.setSettings({[key]:i.checked});applySettings();});add(body,add(l,i,make('span',label)));};
      select('Touch control layout','handedness',[['right','Flight left / weapons right'],['left','Flight right / weapons left']]);select('Touch target size','controlSize',[['normal','Standard'],['large','Large']]);
      check('High-contrast HUD and Intel console','contrast');check('Reduce screen shake, bright screen overlays and UI animation','reducedMotion');check('Cinematic title treatment on mission briefings','cinematic');
      add(body,description('Reduced motion reduces presentation effects, not physical ship speed or hazards.'),button('Restore standard settings',()=>{intel.setSettings({enhanced:false,handedness:'right',controlSize:'normal',contrast:false,reducedMotion:false,cinematic:false});applySettings();render();}));
    }
    if(active==='archive'){
      add(body,heading('Helios mission archive'),description('Canon from the current game; no story or approved dossier is rewritten.'));
      catalog.sectors.forEach((s,i)=>{const disclosure=make('details','','intel-dossier');add(disclosure,make('summary',s.name),make('p',s.text),make('p',s.objective));const id=catalog.sectorBossIds[i];const boss=catalog.bosses[id];if(boss)add(disclosure,heading(boss.codename),make('p',boss.backstory),make('p','Weakness: '+boss.weakness));add(body,disclosure);});
      add(body,heading('Squad raid archive'));catalog.raids.forEach(r=>add(body,add(make('details','','intel-dossier'),make('summary',r.name),make('p',r.story),make('p',r.objective))));
      add(body,heading('Flight support'),description('Export your local Intel record for personal use or beta feedback. No network upload occurs.'),button('Export local Intel data',()=>{const url=URL.createObjectURL(new Blob([intel.export()],{type:'application/json'}));const a=make('a');a.href=url;a.download='aether-intel.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}));
      const a=make('a','Open player website and support','intel-btn');a.href='./command/index.html';a.target='_blank';a.rel='noopener';add(body,a);
    }
  }
  function debrief(report){
    const box=document.getElementById('intel-debrief-summary');if(!box||!report)return;
    box.textContent=(report.enhanced?'ENHANCED · UNRANKED | ':'')+'PRIMARY HIT RATE '+pct(report.hits,report.shots)+' · '+fmt(report.bosses)+' BOSSES · '+fmt(report.incoming)+' DAMAGE RECEIVED';
    if(report.earned.length||report.newBadges.length)box.textContent+=' · '+[...report.earned,...report.newBadges].join(' · ');
  }
  function briefing(){
    const card=document.querySelector('#mission-screen .modal-card');if(!card)return;
    card.classList.remove('intel-cinematic');if(intel.data.settings.cinematic&&!intel.data.settings.reducedMotion){void card.offsetWidth;card.classList.add('intel-cinematic');}
  }
  applySettings();return {applySettings,debrief,briefing,close};
}
