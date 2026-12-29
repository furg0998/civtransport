import {CARGO_DEFS,CARGO_KINDS,CARGO_TIME_PROFILES,VEHICLE_DEFS,cargoPayment,paymentRetention,
  estimateWaterwayTrip,estimateRoundTrip,companyFinancials,operatingTotals,type GameSimulation,type ResourceKind,
  type VehicleKind,type BuildableRoadSurface,type EstimateTerrain} from '@civtransport/sim';

import {cargoWeightLabel} from './cargoLabels.js';

const kinds=(Object.keys(VEHICLE_DEFS) as VehicleKind[]).filter(k=>k!=='barge'&&k!=='sailboat');
// Preserve the courier-first default; the rest comes from the catalogue.
const cargoKinds: readonly ResourceKind[]=['mail',...CARGO_KINDS.filter(c=>c!=='mail')];
const colors=['#e9b562','#c2cbd8','#7bddb4','#77b8f5','#d998df','#df9269'];
const distances=[2,5,10,15,20,25];
type Series={label:string;color:string;values:(number|null)[]};
const money=(n:number)=>'$'+Math.round(n);
const metric=(icon:string,label:string,value:string)=>'<span class="econ-metric" title="'+label+'" aria-label="'+label+': '+value+'"><span aria-hidden="true">'+icon+'</span> '+label.replace('Operating ','').replace('Assessed ','').replace('Net cash change','Cash Δ')+' '+value+'</span>';

/** Pure SVG chart, table below supplies exact accessible values. */
export function economicsChart(xs:number[],series:Series[],yLabel:string,xLabel:string):string{
  const all=series.flatMap(s=>s.values.filter((v):v is number=>v!==null));
  const lo=Math.min(0,...all),hi=Math.max(.01,...all),span=hi-lo;
  const x=(v:number)=>62+(v-xs[0])/(xs[xs.length-1]-xs[0]||1)*420;
  const y=(v:number)=>12+(hi-v)/span*142;
  const ticks=[lo,(lo+hi)/2,hi];
  const lines=series.map(s=>{
    const p=s.values.map((v,i)=>v===null?null:[x(xs[i]),y(v)]);
    if(p.some(v=>v===null))return '';
    return '<polyline fill="none" stroke="'+s.color+'" stroke-width="2" points="'+p.map(v=>v!.join(',')).join(' ')+'"/>'+
      p.map(v=>'<circle cx="'+v![0]+'" cy="'+v![1]+'" r="2.5" fill="'+s.color+'"/>').join('');
  }).join('');
  return '<svg viewBox="0 0 500 190" role="img" aria-label="'+yLabel+' versus '+xLabel+'">'+
    ticks.map(t=>'<line x1="62" y1="'+y(t)+'" x2="482" y2="'+y(t)+'" stroke="#43505b"/><text x="57" y="'+(y(t)+4)+'" text-anchor="end">'+Math.round(t)+'</text>').join('')+
    (lo<0?'<line x1="62" y1="'+y(0)+'" x2="482" y2="'+y(0)+'" stroke="#c2cbd8" stroke-dasharray="4 3"/>':'')+
    xs.filter((_,i)=>xs.length<=8||i===0||i===xs.length-1||i%10===0).map(v=>'<text x="'+x(v)+'" y="171" text-anchor="middle">'+v+'</text>').join('')+lines+
    '<text x="272" y="187" text-anchor="middle">'+xLabel+'</text></svg>'+
    '<div class="econ-legend">'+series.map(s=>'<span style="color:'+s.color+'">'+s.label+(s.values.every(v=>v===null)?' (unavailable)':'')+'</span>').join('')+'</div>';
}

export function economicsSamples(sim:GameSimulation,cargo:ResourceKind,terrain:EstimateTerrain,surface:BuildableRoadSurface,supplyPerMonth?:number){
  return kinds.map(kind=>({kind,samples:distances.map(distance=>estimateRoundTrip({kind,cargo,distance,terrain,surface,
    supplyPerMonth,techs:sim.state.playerTechsUnlocked,neutralWeights:sim.options.neutralWeights,legacyPayout:sim.options.legacyPayout,operatingCosts:sim.options.operatingCosts}))}));
}

export class EconomicsDialog {
  readonly el:HTMLDialogElement;
  private selectedId:string|null=null;
  private openFrom:HTMLElement|null=null;
  constructor(host:HTMLElement,private readonly sim:GameSimulation){
    this.el=document.createElement('dialog');this.el.className='economics-dialog';this.el.setAttribute('aria-labelledby','econ-title');
    this.el.innerHTML=`
      <div class="econ-header"><h2 id="econ-title">Transport economics</h2><button class="hud-btn" data-econ-close aria-label="Close transport economics">✕</button></div>
      <div class="econ-controls">
        <label title="Weight icon shows cargo weight class">Cargo<select data-econ-cargo>${cargoKinds.map(c=>`<option value="${c}">${cargoWeightLabel(c)}</option>`).join('')}</select></label>
        <label>Terrain<select data-econ-terrain><option value="plains">Flat plains</option><option value="hills">Hills</option><option value="forest">Forest</option><option value="mountain">Mountains</option><option value="marsh">Marsh</option></select></label>
        <label>Supply<select data-econ-supply><option value="">Unlimited</option><option value="1">1 unit/mo</option><option value="3">3 units/mo</option><option value="6">6 units/mo</option><option value="12">12 units/mo</option><option value="24">24 units/mo</option></select></label>
        <label>Road<select data-econ-road><option value="dirt">Dirt</option><option value="trail">Trail</option><option value="cobble">Cobblestone</option></select></label>
        <label>Payout speed<select data-econ-speed><option value=".2">0.20 hex/s</option><option value=".4" selected>0.40 hex/s</option><option value=".8">0.80 hex/s</option></select></label>
        <label>Transporters<select data-econ-kind><option value="all">All classes</option>${kinds.map(k=>`<option value="${k}">${VEHICLE_DEFS[k].label}</option>`).join('')}</select></label>
        <label>Distance<select data-econ-distance>${distances.map(d=>`<option value="${d}" ${d===10?'selected':''}>${d} hexes</option>`).join('')}</select></label>
        <label>Water direction<select data-econ-current><option value="downstream">Downstream</option><option value="upstream">Upstream</option><option value="calm">Lake / calm</option></select></label>
        <label>Water fees<select data-econ-feeder><option value="0">Wharf only (hypothetical final delivery)</option><option value="1">Two 2-hex road feeders</option></select></label>
      </div>
      <div data-econ-results></div>`;
    this.el.querySelector('[data-econ-close]')!.addEventListener('click',()=>this.el.close());
    this.el.querySelectorAll('select').forEach(e=>e.addEventListener('change',()=>this.render()));
    this.el.addEventListener('close',()=>{if(this.openFrom?.isConnected)this.openFrom.focus();});
    host.appendChild(this.el);
  }
  get open(){return this.el.open;}
  show(selectedId:string|null){
    this.selectedId=selectedId;this.openFrom=document.activeElement as HTMLElement;
    const v=this.sim.knownVehicles.find(v=>v.id===selectedId);
    if(v?.cargoKind||v?.order)this.select('cargo').value=v.cargoKind??v.order!.cargo;
    this.render();if(!this.el.open)this.el.showModal();
  }
  private select(name:string){return this.el.querySelector<HTMLSelectElement>('[data-econ-'+name+']')!;}
  private render(){
    const cargo=this.select('cargo').value as ResourceKind,terrain=this.select('terrain').value as EstimateTerrain,
      surface=this.select('road').value as BuildableRoadSurface,speed=Number(this.select('speed').value),
      chosen=this.select('kind').value,distance=Number(this.select('distance').value),
      supply=this.select('supply').value?Number(this.select('supply').value):undefined;
    const p=CARGO_TIME_PROFILES[cargo],keyTimes=[0,p.grace,p.grace+p.halfLife,p.grace+2*p.halfLife,p.grace+4*p.halfLife];
    const times=[0,...Array.from({length:41},(_,i)=>p.grace+i*p.halfLife/10)];
    const samples=economicsSamples(this.sim,cargo,terrain,surface,supply).filter(s=>chosen==='all'||s.kind===chosen);
    const series=(field:'revenue'|'profit'|'profitPerMinute')=>samples.map(s=>({
      label:VEHICLE_DEFS[s.kind].label,color:colors[kinds.indexOf(s.kind)],values:s.samples.map(v=>v?.[field]??null)}));
    const current=this.select('current').value as 'downstream'|'upstream'|'calm';
    const feeder=this.select('feeder').value==='1';
    const land=feeder?estimateRoundTrip({kind:'horse_cart',cargo,distance:2,terrain:'plains',surface:'dirt',techs:this.sim.state.playerTechsUnlocked}):null;
    const waterRows=[2,10,25].map(d=>{
      const result=estimateWaterwayTrip({distance:d,direction:current,cargos:[{cargo,supplyPerMonth:supply,units:30},{cargo:cargo==='stone'?'wood':'stone',supplyPerMonth:supply,units:30}],feederSeconds:land?land.cycleSeconds*2:0,feederLoadedSeconds:land?land.loadedSeconds*2:0,feederCosts:land?land.costs*2:0,feederDistance:land?4:0,feederCapital:land?VEHICLE_DEFS.horse_cart.cost*2:0});
      return `<tr><th>${d}</th>${result?[result.units+' / '+result.weight,result.outboundSeconds.toFixed(1),result.returnSeconds.toFixed(1),money(result.revenue),money(result.costs),money(result.profitPerMonth),money(result.capital),Math.round(result.roiPerYear)+'%',result.paybackMonths===null?'No payback':result.paybackMonths.toFixed(1)].map(x=>`<td>${x}</td>`).join(''):'<td colspan="9">Unavailable</td>'}</tr>`;
    }).join('');
    const actual=companyFinancials(this.sim.state),vehicle=this.sim.knownVehicles.find(v=>v.id===this.selectedId);
    const vf=vehicle?operatingTotals(vehicle):null;
    const retired=Object.values(this.sim.state.retiredVehicles).sort((a,b)=>b.soldAt-a.soldAt);
    const soldRows=retired.slice(0,20).map(v=>{const f=operatingTotals(v);return `<tr><th>${v.name}</th><td>${money(v.saleProceeds)}</td><td>${money(f.revenue)}</td><td>${money(f.assessed)}</td><td>${money(f.profit)}</td></tr>`;}).join('');
    this.el.querySelector('[data-econ-results]')!.innerHTML=`
      <div class="econ-actual"><h3>Company ledger (actual)</h3>
        <div class="econ-metrics">${metric("💰","Revenue",money(actual.revenue))}${metric("−","Assessed costs",money(actual.assessed))}${metric("✓","Paid",money(actual.paid))}${metric("!","Unpaid",money(actual.unpaid))}${metric("↗","Operating profit",money(actual.profit))}</div>
        <div class="econ-metrics">${metric("🐴","Purchases",money(actual.vehiclePurchases))}${metric("↗","Vehicle sales",money(actual.vehicleSales))}${metric("🛣","Infrastructure",money(actual.infrastructure))}${metric("⚗","Research",money(actual.research))}${this.sim.mode==='conflict'?metric("⚑","Defence recruitment",money(actual.defence)):''}${metric("⇄","Net cash change",money(actual.netCashChange))}</div>
        ${vf?`<div><strong>Selected</strong> <span class="econ-metrics">${metric("💰","Credited earnings",money(vf.revenue))}${metric("−","Costs",money(vf.assessed))}${metric("↗","Profit",money(vf.profit))}${metric("🐴","Purchase",money(vf.purchase))}</span></div>`:''}
        ${soldRows?`<details class="econ-note"><summary>Sold transporters (${retired.length})</summary><p>Most recent 20 · final delivery credits still accrue to their historical accounts.</p><div class="econ-table-wrap"><table><thead><tr><th>Name</th><th>Sale</th><th>Credited</th><th>Costs</th><th>Profit</th></tr></thead><tbody>${soldRows}</tbody></table></div></details>`:''}
        <button class="hud-btn" data-econ-refresh>↻ Refresh</button></div>
      <details class="econ-note"><summary>Estimate assumptions</summary>Rested start, empty return. Supply estimates use steady production and partial loads/waiting; actual stock varies. Ongoing profit uses cumulative costs, payback covers transporter purchase only (not roads). Excludes traffic, city bonuses and stations. Uniform terrain; mountain assumes a legal pass. ${surface==='cobble'&&!this.sim.hasPlayerTech('cobblestone_roads')?'Cobblestone is hypothetical until researched.':''}</details>
      <h3>Water network comparison · ${current}</h3>
      <p>Illustrative mixed hold (up to 30 selected cargo + 30 heavy cargo); two $100 wharves included. City payment is split across contributing vehicles only on final delivery. Wharf/station waiting does not age cargo; barge travel ages it at half rate. Feeder scenario includes two carts and illustrative trip costs/time, not road construction or queueing. Water route length and useful distance are assumed equal for these scenarios.</p>
      ${vehicle?.bargeOrder?`<p>Assigned water legs: ${vehicle.bargeOrder.stops.slice(1).map((stop,i)=>{const t=this.sim.bargeRouteSeconds(vehicle.bargeOrder!.stops[i].wharf,stop.wharf,vehicle.kind);return t===null?'Unavailable':t.toFixed(1)+'s';}).join(' · ')}</p>`:''}
      <div class="econ-table-wrap"><table><thead><tr><th>Hexes</th><th>Units / weight</th><th>Out s</th><th>Return s</th><th>Gross</th><th>Costs</th><th>Profit/mo</th><th>Capital</th><th>ROI/yr</th><th>Payback mo</th></tr></thead><tbody>${waterRows}</tbody></table></div>
      <h3>Investment at ${distance} hexes</h3><div class="econ-table-wrap"><table><thead><tr><th>Transporter</th><th title="Purchase price">Buy $</th><th title="Annual upkeep">Upkeep $/yr</th><th title="Net operating profit per game month">Net $/mo</th><th title="Annual operating return on purchase price">ROI / yr</th><th title="Estimated months to recover purchase price">Payback (mo)</th></tr></thead><tbody>
      ${samples.map(s=>{const v=s.samples[distances.indexOf(distance)];return '<tr><th scope="row">'+VEHICLE_DEFS[s.kind].label+'</th>'+
        (v?[VEHICLE_DEFS[s.kind].cost,v.annualUpkeep,Math.round(v.profitPerMonth),Math.round(v.roiPerYear)+'%',v.paybackMonths===null?'No payback':Math.max(1,Math.ceil(v.paybackMonths))].map(n=>'<td>'+n+'</td>').join(''):'<td colspan="5">Unavailable</td>')+'</tr>';}).join('')}
      </tbody></table></div>
      <div class="econ-charts">
        <section><h3>Value retained (%)</h3>${economicsChart(times,[{label:CARGO_DEFS[cargo].label,color:colors[0],values:times.map(t=>100*paymentRetention(cargo,t))}],'Retention %','simulation seconds')}<p>Grace ${p.grace}s · Half-life ${p.halfLife}s · Floor ${p.floor*100}%</p><details><summary>Retention values</summary><table><thead><tr><th>Seconds</th><th>Retained %</th></tr></thead><tbody>${keyTimes.map(t=>`<tr><td>${t}</td><td>${Math.round(paymentRetention(cargo,t)*100)}</td></tr>`).join('')}</tbody></table></details></section>
        <section><h3>Payout per 10 units ($)</h3>${economicsChart(distances,[{label:CARGO_DEFS[cargo].label,color:colors[0],values:distances.map(d=>Math.round(cargoPayment(cargo,10,d,d/speed).payout))}],'Gross $/10 units','useful hexes')}<p>${speed} hex/s · travel only</p><details><summary>Payout values</summary><table><thead><tr><th>Hexes</th><th>Gross $/10 units</th></tr></thead><tbody>${distances.map(d=>`<tr><td>${d}</td><td>${Math.round(cargoPayment(cargo,10,d,d/speed).payout)}</td></tr>`).join('')}</tbody></table></details></section>
        <section><h3>Revenue / delivery ($)</h3>${economicsChart(distances,series('revenue'),'Gross $/delivery','useful hexes')}</section>
        <section><h3>Profit / trip ($)</h3>${economicsChart(distances,series('profit'),'Profit $/trip','useful hexes')}</section>
        <section><h3>Profit / min ($)</h3>${economicsChart(distances,series('profitPerMinute'),'Profit $/min','useful hexes')}</section>
      </div>
      <details><summary>Trip details at ${distance} hexes</summary><div class="econ-table-wrap"><table><thead><tr><th>Transporter</th><th title="Cargo units" aria-label="Cargo units">📦</th><th title="Loaded seconds" aria-label="Loaded seconds">⏳ Out</th><th title="Return seconds" aria-label="Return seconds">↩ s</th><th title="Cycle seconds" aria-label="Cycle seconds">🔁 s</th><th title="Gross revenue" aria-label="Gross revenue">💰 $</th><th title="Costs" aria-label="Costs">− $</th><th title="Profit" aria-label="Profit">↗ $</th><th title="Profit per minute" aria-label="Profit per minute">↗ $/min</th></tr></thead><tbody>
      ${samples.map(s=>{const v=s.samples[distances.indexOf(distance)];return '<tr><th scope="row">'+VEHICLE_DEFS[s.kind].label+'</th>'+
        (v?[v.units,Math.round(v.loadedSeconds),Math.round(v.returnSeconds),Math.round(v.cycleSeconds),Math.round(v.revenue),Math.round(v.costs),Math.round(v.profit),Math.round(v.profitPerMinute)].map(n=>'<td>'+n+'</td>').join(''):'<td colspan="8">Unavailable on this road or cargo</td>')+'</tr>';}).join('')}
      </tbody></table></div></details>`;
    this.el.querySelector('[data-econ-refresh]')?.addEventListener('click',()=>this.render());
  }
}
