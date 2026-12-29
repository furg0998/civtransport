import {CARGO_DEFS,CARGO_KINDS,SIM_CONFIG,type HexTile} from '@civtransport/sim';
import {cargoWeightLabel} from './cargoLabels.js';

/** Station storage is per cargo, unlike the shared wharf hold. Ordinary
 * stations do not accept mail; show legacy/existing mail only if nonempty. */
export function stationDetailsHtml(tile:HexTile):string{
  const kinds=CARGO_KINDS.filter(c=>c!=='mail'||tile.stockpile.mail>0);
  return `<div class="tile-stats station-details">
    <div class="stat-row"><span>Stored cargo</span><strong>${kinds.reduce((n,c)=>n+Math.floor(tile.stockpile[c]),0)} units</strong></div>
    ${kinds.map(c=>{
      const stock=Math.floor(tile.stockpile[c]),cap=SIM_CONFIG.MAX_TILE_STOCKPILE*(tile.warehouse?2:1),fill=Math.min(100,stock/cap*100);
      return `<div class="stat-row"><span>${cargoWeightLabel(c)}</span><strong>${stock}/${cap}</strong></div><div class="wharf-storage" role="progressbar" aria-label="${CARGO_DEFS[c].label} storage" aria-valuenow="${Math.min(cap,stock)}" aria-valuemax="${cap}"><span class="${fill>=90?'wharf-full':''}" style="width:${fill}%"></span></div>`;
    }).join('')}
  </div>`;
}
