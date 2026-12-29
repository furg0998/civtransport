import {describe,it,expect} from 'vitest';
import {GameSimulation,getTechDef} from '@civtransport/sim';
import {technologyTreeHtml,visibleTechnologies,techNodeState} from '../src/ui/technologyTree.js';

describe('technology tree view',()=>{
  it('shows three lanes, six ages, core progress, and an actionable existing technology',()=>{
    const sim=new GameSimulation(42);sim.state.metrics.totalUnitsDelivered.food=12;
    const html=technologyTreeHtml(sim,'player','pack_saddles');
    expect(html.match(/class="tech-lane-name"/g)).toHaveLength(3);
    expect(html.match(/class="tech-age-head"/g)).toHaveLength(7);
    expect(html).toContain('0/3 branches complete');
    expect(html).toContain('data-ptech="pack_saddles"');
    expect(techNodeState(sim,getTechDef('pack_saddles')!)).toBe('Available');
    expect(sim.researchPlayerTech('pack_saddles').ok).toBe(true);
    expect(techNodeState(sim,getTechDef('pack_saddles')!)).toBe('Researched');
    expect(technologyTreeHtml(sim,'player','pack_saddles')).not.toContain('data-ptech="pack_saddles"');
  });
  it('never exposes a purchase for planned or starter nodes; peaceful omits military',()=>{
    const sim=new GameSimulation(42);
    expect(technologyTreeHtml(sim,'player','improved_hulls')).not.toContain('data-ptech=');
    expect(technologyTreeHtml(sim,'player','wheelmaking')).not.toContain('data-ptech=');
    expect(visibleTechnologies(sim,'civ').map(t=>t.id)).not.toContain('military_organisation');
    expect(visibleTechnologies(new GameSimulation(42,15,{mode:'conflict'}),'civ').map(t=>t.id)).toContain('military_organisation');
  });
  it('restores shared national active research after loading with no known city dependence',()=>{
    const s=new GameSimulation(42);expect(s.sponsorCivTech().ok).toBe(true);
    const a=technologyTreeHtml(s,'civ','granaries'),b=technologyTreeHtml(GameSimulation.fromSnapshot(s.snapshot()),'civ','granaries');
    expect(a).toBe(b);expect(a).toContain('45 / 55 pts');
  });
});
