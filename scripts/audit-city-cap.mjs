/** Diagnostic only: compare the new cap to static freshwater site potential.
 * npm run build --workspace=@civtransport/sim && node scripts/audit-city-cap.mjs
 * Not an autonomous-settlement prediction: ignores fog, intervening travel,
 * production, city expansion, reservations and wealth. Greedy packing is not
 * an upper bound; it is one feasible arrangement under spacing alone.
 */
import {GameSimulation,MAP_SIZES,nearFreshwater,hexDistance,expeditionRestTile} from '../packages/sim/dist/index.js';
const records=[];
for(const size of MAP_SIZES)for(const seed of [0,42,77,4294967295]){
  const start=performance.now(),sim=new GameSimulation(seed,size.radius),capital=sim.state.cities[0].center;
  const eligible=[...sim.state.tiles.values()].filter(t=>t.building==='none'&&t.terrain==='plains'&&expeditionRestTile(t)&&nearFreshwater(sim.state.tiles,t));
  eligible.sort((a,b)=>hexDistance(a,capital)-hexDistance(b,capital)||a.q-b.q||a.r-b.r);
  // Iteratively add the first candidate 5–9 from its nearest current town.
  const accepted=[capital];
  let grew=true;
  while(grew){
    grew=false;
    for(const t of eligible){
      const closest=Math.min(...accepted.map(c=>hexDistance(c,t)));
      if(closest>=5&&closest<=9){accepted.push(t);grew=true;}
    }
  }
  records.push({size:size.id,seed,cap:size.cityLimit,tiles:sim.state.tiles.size,
    freshPlains:eligible.length,greedyCentres:accepted.length,generationAndAuditMs:Math.round(performance.now()-start)});
}
console.table(records);
