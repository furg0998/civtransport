// Reproducible representative route estimates. npm run build first.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {estimateRoundTrip,capacityForWeight,VEHICLE_DEFS,monthlyUpkeep} from '../../packages/sim/dist/index.js';
const kinds=Object.keys(VEHICLE_DEFS);
const cases=[
 {name:'short mail courier',cargo:'mail',terrain:'plains',surface:'dirt',distance:2},
 {name:'long mail courier',cargo:'mail',terrain:'plains',surface:'dirt',distance:10},
 {name:'long food',cargo:'food',terrain:'plains',surface:'dirt',distance:10},
 {name:'hilly quarry',cargo:'stone',terrain:'hills',surface:'trail',distance:5},
 {name:'mountain quarry',cargo:'stone',terrain:'mountain',surface:'trail',distance:5},
 {name:'bulk trunk',cargo:'stone',terrain:'plains',surface:'cobble',distance:15},
 {name:'limited mail',cargo:'mail',terrain:'plains',surface:'dirt',distance:2,supplyPerMonth:1},
];
const rows=cases.map(c=>({scenario:c,vehicles:kinds.map(kind=>({kind,estimate:estimateRoundTrip({...c,kind,techs:[]})}))}));
for(const r of rows) if(r.scenario.supplyPerMonth)for(const {estimate:e} of r.vehicles)if(e)assert(e.units*12/e.cycleSeconds<=r.scenario.supplyPerMonth+1e-9);
const trace={weightClasses:[1,2,3,4],capacity:kinds.map(kind=>({kind,purchase:VEHICLE_DEFS[kind].cost,annualUpkeep:Math.round(monthlyUpkeep(kind,[])*12),units:[1,2,3,4].map(w=>capacityForWeight(kind,w,[]).units)})),routes:rows};
await writeFile(process.argv[2]||'/tmp/civ-balance-routes.json',JSON.stringify(trace,null,2)+'\n',{flag:'wx'});
for(const {scenario,vehicles} of rows)console.log(scenario.name,vehicles.map(({kind,estimate:e})=>[kind,e?+e.profitPerMinute.toFixed(2):null,e?.paybackMonths===null?'no payback':e?+e.paybackMonths.toFixed(1):null]));
