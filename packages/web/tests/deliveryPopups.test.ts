import { describe,it,expect } from 'vitest';
import {deliveryCreditLabels,DELIVERY_PREVIEW_SECONDS,DELIVERY_FLIGHT_SECONDS,DELIVERY_CREDIT_SECONDS} from '../src/renderer/deliveryPopups.js';
describe('delivery credit labels',()=>{
  const source={x:0,y:0},credits=[{vehicleId:'final',amount:5},{vehicleId:'boat',amount:12},{vehicleId:'feeder',amount:3}];
  const targets=new Map([['final',{x:5,y:0}],['boat',{x:100,y:20}],['feeder',{x:-100,y:20}]]);
  it('shows one total then flies the exact shares toward their moving targets',()=>{
    expect(deliveryCreditLabels(.3,20,credits,'final',source,targets,1)).toEqual([{x:0,y:0,text:'+$20',alpha:1}]);
    const mid=deliveryCreditLabels(DELIVERY_PREVIEW_SECONDS+DELIVERY_FLIGHT_SECONDS/2,20,credits,'final',source,targets,1);
    expect(mid.map(l=>l.text)).toEqual(['$5','$12','$3']);
    expect(mid[1].x).toBeCloseTo(50);expect(mid[2].x).toBeCloseTo(-50);
    targets.set('boat',{x:130,y:40});
    const end=deliveryCreditLabels(DELIVERY_PREVIEW_SECONDS+DELIVERY_FLIGHT_SECONDS,20,credits,'final',source,targets,1);
    expect(end[1].x).toBeCloseTo(130);expect(end[1].y).toBeCloseTo(40);
    expect(deliveryCreditLabels(DELIVERY_CREDIT_SECONDS,20,credits,'final',source,targets,1)).toEqual([]);
  });
  it('a direct delivery remains a single total without a transfer animation',()=>{
    expect(deliveryCreditLabels(1,20,[{vehicleId:'final',amount:20}],'final',source,targets,1)).toHaveLength(1);
    expect(deliveryCreditLabels(1,20,[{vehicleId:'final',amount:20}],'final',source,targets,1)[0].text).toBe('+$20');
  });
});

it('labels a share attributed to a sold intermediary rather than suggesting an active carrier',()=>{
  const labels=deliveryCreditLabels(1.9,10,[{vehicleId:'sold',amount:7},{vehicleId:'final',amount:3}],'final',{x:0,y:0},new Map(),1,new Set(['sold']));
  expect(labels.map(l=>l.text)).toEqual(['$7 · sold','$3']);
});
