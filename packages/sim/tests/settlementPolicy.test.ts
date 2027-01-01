import {describe,it,expect} from 'vitest';
import {GameSimulation,SIM_CONFIG as C,hexKey,hexDistance,localSettlementFrontier,settlementRequirements,hexDisk,type City,type ExpeditionEvent} from '../src/index.js';
import {makeTile,until} from './orderFixtures.js';
const at=(q:number,r=0)=>({q,r});
const group=(s:GameSimulation)=>s.state.expeditions.filter(e=>e.kind==='settler');
const dispatch=(s:GameSimulation,c:City)=>s['stepSettlementFounding'](c);
function corridor(){
  const s=new GameSimulation(42,60,{discovery:'all'}),capital=s.state.cities[0];
  s.state.tiles.clear();s.state.discovered={};s.state.expeditions=[];s.state.expeditionEvents=[];s.state.settlementReservations={};
  for(let q=-12;q<=58;q++)s.state.tiles.set(hexKey(at(q)),makeTile(at(q)));
  for(const q of [6,26,46]){
    const lake=makeTile(at(q,-1));lake.terrain='river';lake.water={kind:'lake',mask:0,freshwater:true};s.state.tiles.set(hexKey(lake),lake);
  }
  const cities=[0,20,40].map((q,i)=>({...structuredClone(capital),id:'city-'+(i+1),center:at(q),tiles:[at(q)],population:100,housingCapacity:120,wealth:1000,foodResilienceMonths:6,foodLastSurplus:30,foodDeliveredThisMonth:50,settlerProgress:100,activeProject:null}));
  s.state.cities=cities;
  for(const c of cities){const t=s.getTile(c.center)!;t.building='city_hall';t.cityId=c.id;}
  s.state.populationLedger.initial=300;
  s.revealFromObservation(at(0),60);
  return {s,cities};
}
function foundEvent(month:number,number:number):ExpeditionEvent{
  return {time:month*C.SECONDS_PER_MONTH,month,id:'exp-'+number,kind:'settler',action:'found',pos:at(6),people:10,endurance:0,homeId:'city-1'};
}
describe('national expansion pacing',()=>{
  it('scales population/wealth by already established and reserved towns, leaves a treasury floor, and caps late escalation',()=>{
    const first=settlementRequirements(1,0),next=settlementRequirements(2,0);
    expect(first).toEqual({minimumPopulation:54,minimumWealth:140,wealthCost:100});
    expect(next).toEqual({minimumPopulation:57,minimumWealth:155,wealthCost:115});
    expect(settlementRequirements(1,1)).toEqual(next);
    expect(settlementRequirements(3,2)).toEqual({minimumPopulation:66,minimumWealth:200,wealthCost:160});
    expect(settlementRequirements(50,0)).toEqual({minimumPopulation:90,minimumWealth:320,wealthCost:280});
    const {s,cities}=corridor(),requirements=settlementRequirements(3,0);
    cities[0].population=requirements.minimumPopulation-1;
    dispatch(s,cities[0]);expect(group(s)).toHaveLength(0);
    cities[0].population=requirements.minimumPopulation;
    cities[0].wealth=requirements.minimumWealth-1;
    dispatch(s,cities[0]);expect(group(s)).toHaveLength(0);
    cities[0].wealth=requirements.minimumWealth;
    dispatch(s,cities[0]);expect(group(s)).toHaveLength(1);
    expect(cities[0].wealth).toBe(C.SETTLEMENT_RETAINED_WEALTH);
    expect(cities[0].population).toBe(requirements.minimumPopulation-C.SETTLER_PEOPLE);
  });
  it('reserves at most two national slots, charges the second tier, and allows no third physical founding inside a rolling year',()=>{
    const {s,cities}=corridor();
    for(const city of cities)dispatch(s,city);
    expect(group(s)).toHaveLength(2);
    expect(group(s).map(g=>g.settlementWealthCost)).toEqual([130,145]);
    expect(s.settlementStatus()).toMatchObject({recentFoundings:0,pending:2,limit:2});
    // Actual parties walk to their distinct reserved sites.
    until(s,()=>s.state.cities.length===5,60);
    expect(s.settlementStatus()).toMatchObject({recentFoundings:2,pending:0});
    const months=s.state.expeditionEvents.filter(e=>e.action==='found').map(e=>e.month);
    expect(months).toHaveLength(2);
    cities[2].population=100;cities[2].wealth=1000;cities[2].settlerProgress=100;
    const first=Math.min(...months);
    s.state.monthIndex=first+C.SETTLEMENT_WINDOW_MONTHS-1;
    dispatch(s,cities[2]);expect(group(s)).toHaveLength(0);
    s.state.monthIndex=first+C.SETTLEMENT_WINDOW_MONTHS;
    dispatch(s,cities[2]);expect(group(s)).toHaveLength(1);
    expect(s.settlementStatus().recentFoundings).toBeLessThan(2);
  });
  it('grandfathers old travelling parties but waits at the valid site until the founding quota opens',()=>{
    const {s,cities}=corridor();
    dispatch(s,cities[0]);const g=group(s)[0],target=g.target!;
    // Simulate loading an older save with two recent foundings and an
    // outstanding reservation; pre-existing party cost is not repriced.
    delete g.settlementWealthCost;
    g.pos={...target};g.path=[];s.state.monthIndex=8;
    s.state.expeditionEvents.push(foundEvent(7,80),foundEvent(8,81));
    s['stepExpeditions'](.05);
    expect(s.state.cities).toHaveLength(3);expect(g.status).toBe('outbound');
    expect(s.state.settlementReservations[hexKey(target)]).toBe(g.id);
    s.state.monthIndex=18;s['stepExpeditions'](.05);expect(s.state.cities).toHaveLength(3);
    s.state.monthIndex=19;s['stepExpeditions'](.05);expect(s.state.cities).toHaveLength(4);
    expect(group(s)).toHaveLength(0);
    expect(s.settlementStatus().recentFoundings).toBe(2);
  });
  it('refunds the precise charge for cancellation, including historical absent-charge parties',()=>{
    for(const old of [false,true]){
      const {s,cities}=corridor();dispatch(s,cities[0]);const g=group(s)[0];
      const expected=old?C.SETTLING_WEALTH_COST:g.settlementWealthCost!;
      if(old){
        const difference=g.settlementWealthCost!-expected;
        cities[0].wealth+=difference;s.state.populationLedger.settlementCharges-=difference;delete g.settlementWealthCost;
      }
      // Cancel with target occupied and physically return to the still-home city.
      s.getTile(g.target!)!.building='station';
      s['stepExpeditions'](.05);
      expect(group(s)).toHaveLength(0);
      expect(s.state.populationLedger.settlementRefunds).toBe(expected);
      expect(cities[0].wealth).toBe(1000);
      expect(cities[0].population).toBe(100);
      expect(s.settlementStatus()).toMatchObject({pending:0,recentFoundings:0});
    }
  });
  it('prevents inland leapfrogging while permitting nearby frontier and the first capital',()=>{
    const {s,cities}=corridor(),[first,second]=cities;
    expect(localSettlementFrontier(first,at(6),[first])).toBe(true);
    expect(localSettlementFrontier(first,at(26),cities)).toBe(false);
    expect(localSettlementFrontier(second,at(26),cities)).toBe(true);
    // Make six equally spaced neighbours around a central town: any valid
    // outside site in its neighbourhood is closer to a surrounding city.
    const center={...first,center:at(0)};
    const surrounding=[at(6),at(6,-6),at(0,-6),at(-6),at(-6,6),at(0,6)].map((p,i)=>({...first,id:'ring-'+i,center:p}));
    const all=[center,...surrounding];
    const candidates=[...hexDisk(center.center,C.SETTLEMENT_MAX_SPACING)].filter(p=>
      all.every(c=>hexDistance(p,c.center)>=C.SETTLEMENT_MIN_SPACING)&&localSettlementFrontier(center,p,all));
    expect(candidates).toHaveLength(0);
    // Only the second city's freshwater region is legal; first should not
    // route to it even after accumulating all progress and wealth.
    s.state.tiles.delete(hexKey(at(6,-1)));
    dispatch(s,first);expect(group(s)).toHaveLength(0);
    dispatch(s,second);expect(group(s)).toHaveLength(1);
    expect(group(s)[0].homeId).toBe(second.id);
  });
  it('preserves the derived quota and refundable charge after a full-size save/restore',()=>{
    const s=new GameSimulation(42,15,{discovery:'all'}),c=s.state.cities[0];
    c.population=75;c.housingCapacity=100;c.wealth=300;c.foodLastSurplus=10;c.foodResilienceMonths=6;c.settlerProgress=100;
    dispatch(s,c);expect(group(s)).toHaveLength(1);
    const restored=GameSimulation.fromSnapshot(s.snapshot());
    expect(restored.snapshot()).toStrictEqual(s.snapshot());
    expect(restored.settlementStatus()).toEqual(s.settlementStatus());
    expect(group(restored)[0].settlementWealthCost).toBe(100);
    for(const dt of [.1,2,5,12,36]){
      s.step(dt);restored.step(dt);expect(restored.snapshot()).toStrictEqual(s.snapshot());
    }
  });
});
