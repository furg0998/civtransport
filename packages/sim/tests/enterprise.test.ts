import {GameSimulation,hexNeighbors,hexKey,researchAge} from '../src/index.js';
import {describe,it,expect} from 'vitest';
describe('company enterprise',()=>{
  it('gates the Ancient era on any two complete Early Settlement branches',()=>{
    for(const ids of [['pack_saddles','cargo_baskets','animal_husbandry','timber_bridges'],['pack_saddles','cargo_baskets','animal_husbandry','surveying','warehousing'],['timber_bridges','surveying','warehousing']] as const){
      const s=new GameSimulation(42,15,{geography:'legacy'});s.state.playerMoney=1000;s.state.metrics.totalUnitsDelivered.wood=100;
      expect(s.previewPlayerResearch('handcarts').ok).toBe(false);
      s.state.playerTechsUnlocked=[...ids];expect(researchAge(s.state,'player')).toBe(2);expect(s.previewPlayerResearch('handcarts').ok).toBe(true);
    }
  });
  it('charges forest investment once, saves the timer and matures after six months',()=>{
    const s=new GameSimulation(42,15,{discovery:'all',geography:'legacy'});s.state.playerTechsUnlocked.push('forest_planting');
    const t=[...s.state.tiles.values()].find(t=>s.previewEnterprise(t,'plant').ok)!;
    expect(t).toBeDefined();const money=s.state.playerMoney;
    expect(s.fundEnterprise(t,'plant').ok).toBe(true);expect(s.state.playerMoney).toBe(money-25);
    expect(s.fundEnterprise(t,'plant').ok).toBe(false);
    const r=GameSimulation.fromSnapshot(s.snapshot());r.simulateMonths(5);
    expect(r.state.tiles.get(hexKey(t))?.terrain).toBe('plains');expect(r.state.tiles.get(hexKey(t))?.saplingMonths).toBe(1);
    r.simulateMonths(1);expect(r.state.tiles.get(hexKey(t))?.terrain).toBe('forest');
  });
  it('upgrades station storage without changing stock',()=>{
    const s=new GameSimulation(42,15,{discovery:'all',geography:'legacy'});s.state.playerTechsUnlocked.push('warehousing');
    const t=[...s.state.tiles.values()].find(t=>t.building==='none'&&t.terrain==='plains')!;
    expect(s.buildStation(t).ok).toBe(true);t.stockpile.wood=23;const before={...t.stockpile};
    expect(s.fundEnterprise(t,'warehouse').ok).toBe(true);expect(t.warehouse).toBe(true);expect(t.stockpile).toEqual(before);expect(s.fundEnterprise(t,'warehouse').ok).toBe(false);
  });
});

it('survey moves from a chosen city to a known frontier without charging residents',()=>{
  const s=new GameSimulation(42,15,{mode:'peaceful'});s.state.playerTechsUnlocked.push('surveying');
  const home=s.state.cities[0],origin=home.center,pop=home.population;
  const target=[...s.state.tiles.values()].find(t=>s.isDiscovered(t)&&hexNeighbors(t).some(n=>s.getTile(n)&&!s.isDiscovered(n))&&s.previewPlayerExplorer(origin,t).ok)!;
  expect(target).toBeDefined();
  const cash=s.state.playerMoney,seen=Object.keys(s.state.discovered).length;
  expect(s.dispatchPlayerExplorer(origin,target).ok).toBe(true);
  expect(home.population).toBe(pop);expect(s.state.playerMoney).toBe(cash-75);
  expect(Object.keys(s.state.discovered).length).toBe(seen);
  const g=s.state.expeditions.find(g=>g.playerOwned)!;expect(g.people).toBe(0);
  const r=GameSimulation.fromSnapshot(s.snapshot());expect(r.state.expeditions.find(g=>g.playerOwned)?.target).toEqual({q:target.q,r:target.r});
  for(let i=0;i<2400&&r.state.expeditions.some(g=>g.playerOwned);i++)r.step(.025);
  expect(Object.keys(r.state.discovered).length).toBeGreaterThan(seen);
  expect(r.state.expeditions.some(g=>g.playerOwned)).toBe(false);
});
