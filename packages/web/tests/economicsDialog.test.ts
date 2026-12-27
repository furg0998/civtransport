import {describe,it,expect} from 'vitest';
import {GameSimulation} from '@civtransport/sim';
import {economicsChart,economicsSamples} from '../src/ui/economicsDialog.js';
describe('06e economic chart data',()=>{
  it('shows all classes, unavailable ox on dirt and mail vs stone capacities',()=>{
    const s=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    const mail=economicsSamples(s,'mail','plains','dirt'),stone=economicsSamples(s,'stone','hills','dirt');
    expect(mail).toHaveLength(5);expect(mail.find(x=>x.kind==='runner')!.samples[0]!.units).toBe(6);
    expect(stone.find(x=>x.kind==='runner')!.samples[0]!.units).toBe(2);
    expect(stone.find(x=>x.kind==='ox_cart')!.samples.every(v=>v===null)).toBe(true);
  });
  it('includes negative chart values, zero line and unavailable labels',()=>{
    const html=economicsChart([2,10,25],[{label:'Runner',color:'#abc',values:[-2,1,2]},{label:'Ox',color:'#def',values:[null,null,null]}],'Profit','hexes');
    expect(html).toContain('>-2<');expect(html).toContain('stroke-dasharray');expect(html).toContain('Ox (unavailable)');
  });
});
