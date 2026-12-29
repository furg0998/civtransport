import { GameSimulation, TECH_REGISTRY, TECH_AGES, TECH_BRANCHES, BRANCH_LABELS,
  getTechDef, isTechUnlocked, unmetTechPrerequisites, ageProgress, SIM_CONFIG,
  type TechTrack, type TechId, type TechAge, type TechDefinition, type PlayerTechId } from '@civtransport/sim';
import water from '../../../../artwork/07/waterway_manifest.json';
import buildings from '../../../../artwork/00b/building_manifest.json';
import transport from '../../../../artwork/00b/transport_manifest.json';

const waterUrl=new URL('../../../../artwork/07/waterways.png',import.meta.url).href;
const buildingsUrl=new URL('../../../../artwork/00b/atlases/buildings.png',import.meta.url).href;
const transportUrl=new URL('../../../../artwork/00b/atlases/transport.png',import.meta.url).href;
function frameIcon(t:TechDefinition) {
  const cargo=t.icon==='food'||t.icon==='wood'||t.icon==='stone'||t.icon==='mail';
  const rect=cargo?water.cargo[t.icon as keyof typeof water.cargo]:t.icon==='house'?buildings.kinds.house.variants[0].rect:
    transport.kinds[t.icon==='cart'?'horse_cart':'donkey'].directions[0].empty[0];
  const scale=cargo?.5:t.icon==='house'?.6:2;
  const [x,y,w,h]=rect;
  const [aw,ah]=cargo?[384,448]:t.icon==='house'?[104,364]:[128,480];
  const url=cargo?waterUrl:t.icon==='house'?buildingsUrl:transportUrl;
  return `<span class="tech-native-icon" aria-hidden="true" style="width:${w*scale}px;height:${h*scale}px;background-image:url('${url}');background-size:${aw*scale}px ${ah*scale}px;background-position:-${x*scale}px -${y*scale}px"></span>`;
}
export function visibleTechnologies(sim:GameSimulation,track:TechTrack) {
  return TECH_REGISTRY.filter(t=>t.track===track&&(!t.conflictOnly||sim.mode==='conflict'));
}
export function techNodeState(sim:GameSimulation,t:TechDefinition):string {
  if(t.availability==='starter')return 'Starting knowledge';
  if(isTechUnlocked(sim.state,t.id))return 'Researched';
  if(t.availability==='planned')return 'Planned';
  if(sim.state.civActiveResearch===t.id)return 'Researching';
  if(t.track==='player')return sim.previewPlayerResearch(t.id as PlayerTechId).ok?'Available':'Locked';
  return unmetTechPrerequisites(sim.state,t).length?'Locked':'Eligible';
}
export function technologyTreeHtml(sim:GameSimulation,track:TechTrack,selected:TechId) {
  const items=visibleTechnologies(sim,track);
  const t=items.find(t=>t.id===selected)??items[0];
  const summary=sim.researchSummary(track);
  const active=sim.state.civActiveResearch?getTechDef(sim.state.civActiveResearch):undefined;
  const selectedState=techNodeState(sim,t);
  const quote=track==='player'?sim.previewPlayerResearch(t.id as PlayerTechId):undefined;
  const details=`<div class="tech-detail">
    <div class="tech-detail-main">${frameIcon(t)}<div><strong>${t.name}</strong> <span class="tech-status">${selectedState}</span><p>${t.description}</p></div></div>
    <div class="tech-detail-facts">
      <span>${t.core?'Core technology':'Optional / starter'}</span>
      ${t.availability==='implemented'?(track==='player'?'<span>Investment $'+t.cost+'</span><span>Lifetime cargo '+Math.floor(summary.lifetimeCargo)+' / '+t.minCargo+'</span>':'<span>Research '+t.cost+' points</span>'):''}
    </div>
    ${t.prerequisites.length?`<div class="tech-prerequisites">Requires: ${t.prerequisites.map(p=>`<span class="${isTechUnlocked(sim.state,p)?'met':'unmet'}">${isTechUnlocked(sim.state,p)?'✓':'○'} ${getTechDef(p)?.name}${getTechDef(p)?.track!==track?' (nation)':''}</span>`).join(' ')}</div>`:''}
    ${t.availability==='implemented'&&track==='player'&&!isTechUnlocked(sim.state,t.id)?`<button class="hud-btn" data-ptech="${t.id}" ${quote?.ok?'':'disabled'}>Research · $${t.cost}</button>${quote?.ok?'':`<span class="tech-status"> ${quote?.reason}</span>`}`:''}
    ${track==='civ'&&active?`<div class="tech-national-active"><span>National research: ${active.name} · ${Math.floor(sim.state.civResearchPoints)} / ${active.cost} pts</span><button class="hud-btn" data-sponsor ${sim.state.playerMoney<SIM_CONFIG.SPONSOR_CIV_TECH_COST?'disabled':''}>Sponsor ($${SIM_CONFIG.SPONSOR_CIV_TECH_COST})</button></div>`:''}
  </div>`;
  const heads=TECH_AGES.map((name,i)=>{
    const progress=ageProgress(sim.state,track,(i+1) as TechAge);
    return `<div class="tech-age-head"><b>${i+1}. ${name}</b><small>${progress.complete}/3 branches complete · 2 needed</small></div>`;
  }).join('');
  const lanes=TECH_BRANCHES[track].map(branch=>`<div class="tech-lane-name">${BRANCH_LABELS[branch]}</div>`+
    TECH_AGES.map((_,i)=>{
      const age=(i+1) as TechAge;
      const progress=ageProgress(sim.state,track,age).branches.find(b=>b.branch===branch)!;
      const nodes=items.filter(t=>t.branch===branch&&t.age===age);
      return `<section class="tech-lane-cell"><small class="tech-core-progress">${progress.complete?'✓ ':''}${progress.completed}/${progress.total} core</small>${nodes.map(n=>{
        const status=techNodeState(sim,n);
        const missing=unmetTechPrerequisites(sim.state,n);
        return `<button type="button" class="tech-node ${status.toLowerCase().replaceAll(' ','-')} ${n.id===t.id?'selected':''}" data-tech-node="${n.id}" aria-pressed="${n.id===t.id}" title="Inspect ${n.name}"><span class="tech-node-title">${frameIcon(n)}<strong>${n.name}</strong></span><small>${status}${n.core?' · Core':''}</small>${missing.length?`<small class="tech-node-deps">↳ ${missing.map(id=>getTechDef(id)?.name).join(', ')}</small>`:''}</button>`;
      }).join('')}</section>`;
    }).join('')).join('');
  return `<div class="tech-drawer tech-tree-modal">
    <header class="tile-menu-header"><div><div class="tile-menu-title">Technology Trees</div><div class="tile-menu-sub">${track==='civ'?'One shared nation · all towns inherit research':'Company investment · cumulative deliveries'}</div></div><button class="close-btn" data-tech-close aria-label="Close technology trees">✕</button></header>
    <div class="tech-tabs"><button class="hud-btn ${track==='player'?'active':''}" data-tech-track="player" aria-pressed="${track==='player'}">Company</button><button class="hud-btn ${track==='civ'?'active':''}" data-tech-track="civ" aria-pressed="${track==='civ'}">Nation</button><span>Current age: ${TECH_AGES[summary.age-1]} · two branches to advance</span></div>
    ${details}
    <div class="tech-tree-scroll" tabindex="0" aria-label="Scrollable technology tree"><div class="tech-tree-grid"><div class="tech-age-head">Branch / Age</div>${heads}${lanes}<svg class="tech-links" aria-hidden="true"></svg></div></div>
    <small class="tech-legend">Select any node to inspect requirements. Planned features cannot be researched. Company research requires cumulative delivered freight and cash; national research is shared. Company age gate activates when the Early Settlement core is implemented.</small>
  </div>`;
}

/** Draw links only to visible same-tree nodes. Cross-owner requirements are
 * named explicitly in the card and inspector rather than drawing a false lane. */
export function drawTechnologyLinks(host:HTMLElement,sim:GameSimulation,track:TechTrack) {
  const grid=host.querySelector<HTMLElement>('.tech-tree-grid');
  const svg=host.querySelector<SVGSVGElement>('.tech-links');
  if(!grid||!svg)return;
  svg.setAttribute('width',String(grid.scrollWidth));svg.setAttribute('height',String(grid.scrollHeight));
  const bounds=grid.getBoundingClientRect();
  const nodes=new Map([...grid.querySelectorAll<HTMLElement>('[data-tech-node]')].map(el=>[el.dataset.techNode,el]));
  for(const t of visibleTechnologies(sim,track))for(const pre of t.prerequisites){
    const a=nodes.get(pre)?.getBoundingClientRect(),b=nodes.get(t.id)?.getBoundingClientRect();
    if(!a||!b)continue;
    const x=a.right-bounds.left,y=a.top+a.height/2-bounds.top;
    const x2=b.left-bounds.left,y2=b.top+b.height/2-bounds.top;
    const mid=x2>x?(x+x2)/2:Math.max(x,b.right-bounds.left)+7;
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',`M ${x} ${y} H ${mid} V ${y2} H ${x2}`);
    path.setAttribute('class',isTechUnlocked(sim.state,pre)?'met':'unmet');
    svg.append(path);
  }
}
