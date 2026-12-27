import {CARGO_DEFS,VEHICLE_DEFS,type GameSimulation,type HexCoord,type ResourceKind,type VehicleKind} from '@civtransport/sim';
import {describeOrderLocation} from './vehicleDetails.js';
import {fleetRows,type FleetFilters,type FleetSort,type FleetStatus} from './fleetList.js';
import {recommendedTasks,type RecommendedTask} from './recommendedTasks.js';

const cargoes=['food','wood','stone','mail'] as const;
const icons={food:'🌾',wood:'🪵',stone:'🪨',mail:'✉️'} as const;
const columns:[FleetSort,string][]=[['name','Transporter'],['kind','Type'],['status','Status'],['load','Load'],['trips','Trips'],['earned','Earned'],['profit','Profit']];
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const money=(n:number)=>n<0?'−$'+Math.round(-n):'$'+Math.round(n);

export class OperationsDialog {
  private dialog:HTMLDialogElement|null=null;
  private mode:'fleet'|'tasks'='fleet';
  private filters:FleetFilters={search:'',kind:'',status:'',cargo:''};
  private sort:FleetSort='name';
  private descending=false;
  private tasks:RecommendedTask[]=[];
  private signature='';
  private lastRefresh=0;
  constructor(private readonly root:HTMLElement,private readonly sim:GameSimulation,
    private readonly selectVehicle:(id:string)=>void,private readonly selectTile:(coord:HexCoord)=>void){}
  get open(){return !!this.dialog?.open;}
  close():void {
    if(!this.dialog)return;
    this.dialog.close();this.dialog.remove();this.dialog=null;
    const more=this.root.querySelector<HTMLButtonElement>('[data-action="more"]');
    const trigger=this.root.querySelector<HTMLButtonElement>(`[data-action="${this.mode}"]`);
    if(trigger?.getClientRects().length)trigger.focus();
    else if(more?.getClientRects().length)more.focus();
  }
  show(mode:'fleet'|'tasks'):void {
    if(this.open)return;
    this.mode=mode;this.signature='';this.lastRefresh=0;
    const dialog=document.createElement('dialog');
    dialog.className='operations-dialog';dialog.setAttribute('aria-labelledby','operations-title');
    const filter=this.filters;
    dialog.innerHTML=`
      <header class="operations-header"><div><h2 id="operations-title">${mode==='fleet'?'Transporters':'Recommended tasks'}</h2>
        <p>${mode==='fleet'?'Manage your fleet and compare operating performance.':'Live opportunities from discovered towns and available cargo.'}</p></div>
        <button class="hud-btn" data-ops-close aria-label="Close window">✕</button></header>
      ${mode==='fleet'?`
        <div class="fleet-filters">
          <label>Search<input data-fleet-search type="search" placeholder="Transporter name" value="${esc(filter.search)}"></label>
          <label>Type<select data-fleet-kind><option value="">All types</option>${Object.entries(VEHICLE_DEFS).map(([k,v])=>`<option value="${k}" ${filter.kind===k?'selected':''}>${v.label}</option>`).join('')}</select></label>
          <label>Status<select data-fleet-status><option value="">All statuses</option>${(['Working','Idle','Paused','Blocked'] as const).map(s=>`<option ${filter.status===s?'selected':''}>${s}</option>`).join('')}</select></label>
          <label>Cargo<select data-fleet-cargo><option value="">All cargo</option>${cargoes.map(c=>`<option value="${c}" ${filter.cargo===c?'selected':''}>${icons[c]} ${CARGO_DEFS[c].label}</option>`).join('')}</select></label>
          <button class="hud-btn" data-fleet-reset>Clear filters</button>
        </div>
        <div class="operations-count" data-fleet-count></div>
        <div class="operations-scroll"><table class="fleet-table"><thead><tr>${columns.map(([key,label])=>`<th scope="col"><button class="fleet-sort" data-sort="${key}">${label}<span aria-hidden="true"></span></button></th>`).join('')}</tr></thead><tbody data-fleet-body></tbody></table></div>
        <p class="operations-note">Profit = credited delivery earnings less assessed running costs, excluding purchase price. Select a transporter to locate and manage it.</p>`:`
        <div class="operations-count">Top opportunities · updated as the economy changes</div>
        <div class="operations-scroll tasks-list" data-task-body></div>
        <p class="operations-note">Suggestions are not contracts or profit estimates. Distance is straight-line hex distance; road status checks the current known network.</p>`}
    `;
    this.dialog=dialog;this.root.append(dialog);dialog.showModal();
    dialog.querySelector('[data-ops-close]')!.addEventListener('click',()=>this.close());
    dialog.addEventListener('cancel',e=>{e.preventDefault();this.close();});
    if(mode==='fleet'){
      const search=dialog.querySelector<HTMLInputElement>('[data-fleet-search]')!;
      const kind=dialog.querySelector<HTMLSelectElement>('[data-fleet-kind]')!;
      const status=dialog.querySelector<HTMLSelectElement>('[data-fleet-status]')!;
      const cargo=dialog.querySelector<HTMLSelectElement>('[data-fleet-cargo]')!;
      const change=()=>{
        this.filters={search:search.value,kind:kind.value as VehicleKind|'',status:status.value as FleetStatus|'',cargo:cargo.value as ResourceKind|''};
        this.renderFleet();
      };
      search.addEventListener('input',change);
      for(const select of [kind,status,cargo])select.addEventListener('change',change);
      dialog.querySelector('[data-fleet-reset]')!.addEventListener('click',()=>{search.value=kind.value=status.value=cargo.value='';change();});
      dialog.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach(b=>b.addEventListener('click',()=>{
        const key=b.dataset.sort as FleetSort;
        if(this.sort===key)this.descending=!this.descending;
        else {this.sort=key;this.descending=['earned','profit','load','trips'].includes(key);}
        this.renderFleet();
      }));
    }
    // Delegate row actions: the periodically refreshed body has no stale listeners.
    dialog.addEventListener('click',e=>{
      const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if(!b)return;
      if(b.dataset.fleetVehicle){
        const id=b.dataset.fleetVehicle;
        if(this.sim.knownVehicles.some(v=>v.id===id)){this.close();this.selectVehicle(id);}
      }
      if(b.dataset.task!==undefined){
        const t=this.tasks[Number(b.dataset.task)];
        const pos=b.dataset.location==='origin'?t?.origin:t?.city.center;
        if(pos&&this.sim.isDiscovered(pos)){this.close();this.selectTile(pos);}
      }
    });
    this.refresh(1,true);
  }
  /** Only compute while visible, at most once a second. Avoid replacing a
   * focused row button or disrupting a touch/scroll gesture. */
  refresh(delta:number,force=false):void{
    if(!this.open)return;
    this.lastRefresh+=delta;
    if(!force&&this.lastRefresh<1)return;
    const body=this.dialog!.querySelector('[data-task-body],[data-fleet-body]');
    if(!force&&body?.contains(document.activeElement))return;
    this.lastRefresh=0;
    if(this.mode==='fleet')this.renderFleet();else this.renderTasks();
  }
  private renderFleet():void{
    const dialog=this.dialog!;
    const vehicles=this.sim.knownVehicles;
    const rows=fleetRows(vehicles,this.filters,this.sort,this.descending);
    dialog.querySelector('[data-fleet-count]')!.textContent=`${rows.length} of ${vehicles.length} transporters`;
    dialog.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach(b=>{
      const active=b.dataset.sort===this.sort;
      b.closest('th')!.setAttribute('aria-sort',active?(this.descending?'descending':'ascending'):'none');
      b.querySelector('span')!.textContent=active?(this.descending?' ▼':' ▲'):'';
    });
    const html=rows.map(({vehicle:v,name,kind,status,load,trips,earned,profit})=>{
      const cargo=v.cargoKind??v.order?.cargo;
      const capacity=v.kind==='barge'?this.sim.getVehicleCapacity(v.kind):cargo?this.sim.getCargoCapacity(v.kind,cargo).units:null;
      const label=v.kind==='barge'?'mixed':cargo?CARGO_DEFS[cargo].label:'';
      return `<tr><td><button class="fleet-name" data-fleet-vehicle="${esc(v.id)}">${esc(name)}</button></td><td>${kind}</td><td><span class="fleet-status status-${status.toLowerCase()}">${status}</span></td><td>${load}${capacity===null?'':'/'+capacity} ${label}</td><td>${trips}</td><td>${money(earned)}</td><td class="${profit<0?'negative':'positive'}">${money(profit)}</td></tr>`;
    }).join('')||'<tr><td colspan="7" class="ops-empty">No transporters to display. Buy one or clear the filters.</td></tr>';
    this.updateBody('[data-fleet-body]',html);
  }
  private renderTasks():void{
    const tasks=recommendedTasks(this.sim);
    const html=tasks.map((t,i)=>`<article class="task-card">
      <div class="task-heading"><span class="task-priority priority-${t.priority.toLowerCase()}">${t.priority}</span><strong>${icons[t.cargo]} ${CARGO_DEFS[t.cargo].label} → ${esc(t.city.name)}</strong></div>
      <p>${esc(t.reason)}</p>
      <div class="task-route">${t.origin?esc(describeOrderLocation(this.sim,t.origin))+' · '+t.stock+' in stock · '+t.distance+' hexes':'No discovered source currently has stock'}</div>
      <div class="task-meta">${t.origin?(t.roadConnected?'✓ Existing land route':'No existing land route · plan a connection or transfer'):'Explore or wait for supply'}${t.activeServices?' · '+t.activeServices+' active service'+(t.activeServices===1?'':'s')+' already assigned':''}</div>
      <div class="task-actions">${t.origin?`<button class="hud-btn" data-task="${i}" data-location="origin">View source</button>`:''}<button class="hud-btn" data-task="${i}" data-location="destination">View town</button></div>
    </article>`).join('')||'<p class="ops-empty">No current opportunities in explored territory. Check back as towns grow, construction begins or new areas are discovered.</p>';
    this.tasks=tasks;
    this.updateBody('[data-task-body]',html);
  }
  private updateBody(selector:string,html:string):void{
    if(html===this.signature)return;
    this.signature=html;
    const scroll=this.dialog!.querySelector('.operations-scroll')!;
    const top=scroll.scrollTop,left=scroll.scrollLeft;
    this.dialog!.querySelector(selector)!.innerHTML=html;
    scroll.scrollTop=top;scroll.scrollLeft=left;
  }
}
