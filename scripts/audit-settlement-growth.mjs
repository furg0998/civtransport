// Compare identical accelerated growth stress scenarios on baseline and changed engines.
// node scripts/audit-settlement-growth.mjs /path/to/old/dist/index.js packages/sim/dist/index.js
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const [base,changed]=process.argv.slice(2);
const series=[];
for(const [label,path] of [['baseline',base],['paced',changed]]){
  const {GameSimulation}=await import(pathToFileURL(resolve(path)));
  for(const seed of [42,71,123]){
    const sim=new GameSimulation(seed,15,{discovery:'all',geography:'regional-v2'});
    const counts=[1];let maxPending=0;
    for(let month=1;month<=48;month++){
      // Deliberately guarantee wealthy, food-supported, fully prepared donors;
      // this stresses the founding gates, not normal gameplay/economic growth.
      for(const city of sim.state.cities){
        city.population=100;city.housingCapacity=120;city.wealth=1000;city.foodDeliveredThisMonth=100;
        city.foodResilienceMonths=6;city.settlerProgress=100;
      }
      sim.simulateMonths(1);
      counts.push(sim.state.cities.length);
      maxPending=Math.max(maxPending,Object.keys(sim.state.settlementReservations).length);
    }
    const months=sim.state.expeditionEvents.filter(e=>e.action==='found').map(e=>e.month);
    const maxFoundingsInRollingYear=Math.max(0,...months.map(m=>months.filter(n=>n<=m&&n>=m-11).length));
    if(label==='paced'&&(maxFoundingsInRollingYear>2||maxPending>2))throw Error('national constraint violated');
    series.push({label,seed,at12:counts[12],at24:counts[24],at36:counts[36],at48:counts[48],maxPending,maxFoundingsInRollingYear,foundingMonths:months});
  }
}
const supported=[];
for(const [label,path] of [['baseline',base],['paced',changed]]){
  const {GameSimulation}=await import(pathToFileURL(resolve(path)));
  for(const seed of [42,71,123]){
    const sim=new GameSimulation(seed,15,{discovery:'all',geography:'regional-v2'});
    const counts=[1];
    for(let month=1;month<=120;month++){
      // Synthetic regular delivery support, not a transport profitability test.
      // Population, cash, research, projects and progress evolve normally.
      for(const city of sim.state.cities){
        city.foodDeliveredThisMonth+=20;
        if(city.activeProject)city.activeProject.delivered={...city.activeProject.quota};
      }
      sim.simulateMonths(1);
      counts.push(sim.state.cities.length);
    }
    const months=sim.state.expeditionEvents.filter(e=>e.action==='found').map(e=>e.month);
    const maxFoundingsInRollingYear=Math.max(0,...months.map(m=>months.filter(n=>n<=m&&n>=m-11).length));
    if(label==='paced'&&maxFoundingsInRollingYear>2)throw Error('national constraint violated in supported growth');
    supported.push({label,seed,firstFounding:months[0]??null,at24:counts[24],at48:counts[48],at72:counts[72],at120:counts[120],maxFoundingsInRollingYear});
  }
}
console.log(JSON.stringify({stress:series,supported},null,2));
