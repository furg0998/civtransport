import {describe,expect,it} from 'vitest';
import {hexDistance,hexKey,hexDisk} from '@civtransport/sim';
import {hexCentresInBounds,hexToWorld} from '../src/renderer/geometry.js';
describe('viewport-bounded fog',()=>{
  it('matches brute-force map projection at the centre and edges on large maps',()=>{
    for(const radius of [15,30,60,90])for(const [x,y] of [[0,0],[4400,0],[-2100,2200]]){
      const bounds=[x-900,y-600,x+900,y+600] as const;
      const actual=[...hexCentresInBounds(radius,...bounds)].map(hexKey).sort();
      const expected=[...hexDisk({q:0,r:0},radius)].filter(c=>{
        const p=hexToWorld(c.q,c.r,0);return p.x>=bounds[0]&&p.x<=bounds[2]&&p.y>=bounds[1]&&p.y<=bounds[3];
      }).map(hexKey).sort();
      expect(actual).toEqual(expected);
      expect(actual.every(k=>{const [q,r]=k.split(',').map(Number);return hexDistance({q,r},{q:0,r:0})<=radius;})).toBe(true);
    }
  });
  it('visits the same number of hex centres in a fixed viewport regardless of map size when fully inside',()=>{
    const count=(r:number)=>[...hexCentresInBounds(r,-300,-250,300,250)].length;
    expect(count(15)).toBe(count(90));expect(count(90)).toBeLessThan(250);
  });
});
