import {wharfThroughput,WHARF_CARGOS,type GameSimulation,type HexCoord} from '@civtransport/sim';
import {cargoWeightLabel} from './cargoLabels.js';

const signed=(n:number)=>n>0?'+'+n:String(n);
/** Selected wharf: actual previous-month transfer counts, not estimated rate.
 * Current-month counters are always visible for immediate feedback. */
export function wharfDetailsHtml(sim:GameSimulation,coord:HexCoord):string {
  if(!sim.isDiscovered(coord))return '';
  const f=wharfThroughput(sim.state,coord);if(!f)return '';
  const period=f.last??f.current;
  const label=f.last?'Last month':'This month so far';
  const fill=Math.min(100,100*f.stock/f.capacity);
  return `<div class="tile-stats wharf-details">
    <div class="stat-row"><span>Wharf storage</span><strong>${Math.floor(f.stock)}/${f.capacity}</strong></div>
    <div class="wharf-storage" role="progressbar" aria-label="Wharf storage" aria-valuenow="${f.stock}" aria-valuemax="${f.capacity}"><span style="width:${fill}%" class="${fill>=90?'wharf-full':''}"></span></div>
    <div class="stat-row"><span>${label} in / out</span><strong>${period.incoming} / ${period.outgoing}</strong></div>
    <div class="stat-row"><span>Net cargo</span><strong class="${period.net>0?'wharf-accumulating':period.net<0?'wharf-clearing':''}">${signed(period.net)}${period.net>0?' · accumulating':period.net<0?' · clearing':''}</strong></div>
    <table class="wharf-flow-table"><caption>${label} · units</caption><thead><tr><th scope="col">Cargo</th><th scope="col">Stock</th><th scope="col" title="Incoming">In</th><th scope="col" title="Outgoing">Out</th></tr></thead><tbody>${WHARF_CARGOS.map((c,i)=>`<tr><th scope="row">${cargoWeightLabel(c)}</th><td>${Math.floor(f.stockByCargo[c])}</td><td>${period.byCargo[i].incoming}</td><td>${period.byCargo[i].outgoing}</td></tr>`).join('')}</tbody></table>
    ${f.last?`<div class="stat-row"><span>This month so far (in / out)</span><strong>${f.current.incoming} / ${f.current.outgoing}</strong></div>`:''}
  </div>`;
}
