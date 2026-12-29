import { describe, expect, it } from 'vitest';
import { emptyCargoStock, CARGO_DEFS, SIM_CONFIG, VEHICLE_DEFS, edgeTraversalCost, hexEquals, directionBetween, oppositeDir, type ResourceKind, type VehicleKind } from '../src/index.js';
import { A,B,FARM,WOOD,MID,HOUSE,RELAY,APPROACH,ADJACENT_STATION,orderFixture as fixture,buy,order,until } from './orderFixtures.js';

const orderFixture=(surface:'trail'|'dirt'|'cobble'='dirt')=>fixture(surface,{legacyPayout:true});
const events=(s:ReturnType<typeof orderFixture>)=>s.state.recentEvents.filter(e=>e.kind==='delivery');
const proceeds=(cargo:ResourceKind,units:number,distance=1,bonus=1)=>Math.round(units*
  (CARGO_DEFS[cargo].basePayPerUnit+distance*CARGO_DEFS[cargo].distancePayPerUnitPerHex)*
  SIM_CONFIG.DELIVERY_PAYOUT_SCALE*bonus);
const civGain=(units:number)=>units/100*SIM_CONFIG.CITY_WEALTH_PER_100_CARGO*SIM_CONFIG.CITY_WEALTH_DELIVERY_MULT;

describe('individual transporter orders and accounting',()=>{
  it('two different deliveries move concurrently, load/unload only at assigned locations and repeat independently',()=>{
    const s=orderFixture(),food=buy(s,'donkey',FARM),wood=buy(s,'horse',WOOD);
    const fOrder={origin:{...FARM},destination:{...A},cargo:'food' as const,repeat:false};
    expect(s.assignOrder(food.id,fOrder).ok).toBe(true);
    order(s,wood,WOOD,B,'wood',true);
    const before=s.state.playerMoney, [a,b]=s.state.cities;
    const wf=a.wealth,ww=b.wealth,stockF=s.getTile(FARM)!.stockpile.food,stockW=s.getTile(WOOD)!.stockpile.wood;
    // Caller mutations (even reused coordinates) cannot change accepted instructions.
    fOrder.origin.q=999;fOrder.destination.r=999;fOrder.repeat=true;
    expect(food.order).toEqual({origin:FARM,destination:A,cargo:'food',repeat:false});
    until(s,()=>food.state==='to_destination'&&wood.state==='to_destination');
    expect(food.pos).toEqual(FARM);expect(wood.pos).toEqual(WOOD);
    expect(food.route).toEqual([FARM,A]);expect(wood.route).toEqual([WOOD,B]);
    expect([food.cargoKind,wood.cargoKind]).toEqual(['food','wood']);
    expect(s.getTile(FARM)!.stockpile.food).toBe(stockF-food.cargoAmount);
    expect(s.getTile(WOOD)!.stockpile.wood).toBe(stockW-wood.cargoAmount);
    expect(s.state.playerMoney).toBe(before);expect(events(s)).toHaveLength(0);
    const fUnits=food.cargoAmount,wUnits=wood.cargoAmount;
    until(s,()=>food.tripsCompleted===1&&wood.tripsCompleted===1);
    expect(s.state.monthIndex).toBe(0);
    expect(food.state).toBe('idle');expect(food.pos).toEqual(A);expect(food.order).toBeNull();
    expect(wood.order?.repeat).toBe(true);expect(['to_origin','loading','to_destination']).toContain(wood.state);
    expect(food.cargoAmount).toBe(0);expect(wood.cargoAmount).toBe(wood.state==='to_destination'?wUnits:0);
    expect(food.totalEarned).toBe(proceeds('food',fUnits));expect(wood.totalEarned).toBe(proceeds('wood',wUnits));
    expect(s.state.playerMoney-before).toBe(food.totalEarned+wood.totalEarned);
    expect(s.state.metrics.totalRevenue).toBe(food.totalEarned+wood.totalEarned);
    expect(s.state.metrics.totalDeliveries).toBe(2);
    expect(s.state.metrics.totalUnitsDelivered).toEqual(emptyCargoStock({food:fUnits,wood:wUnits}));
    expect(a.totalDeliveriesReceived).toBe(fUnits);expect(b.totalDeliveriesReceived).toBe(wUnits);
    expect(a.foodDeliveredThisMonth).toBe(fUnits);expect(b.foodDeliveredThisMonth).toBe(0);
    expect(a.wealth-wf).toBeCloseTo(civGain(fUnits));expect(b.wealth-ww).toBeCloseTo(civGain(wUnits));
    expect(events(s).map(e=>e.transport?.vehicleId).sort()).toEqual([food.id,wood.id].sort());
    for (const ev of events(s)){
      const v=ev.transport?.vehicleId===food.id?food:wood;
      expect(ev.amount).toBe(v.totalEarned);expect(ev.coord).toEqual(v===food?A:B);
    }
    const fSnapshot=structuredClone(food);
    until(s,()=>wood.tripsCompleted===2);
    // Monthly upkeep may change, but one-time order, load, payment and position must not.
    expect({...food,totalUpkeepPaid:0,operating:null}).toEqual({...fSnapshot,totalUpkeepPaid:0,operating:null});
    expect(s.state.metrics.totalDeliveries).toBe(3);
    expect(events(s).filter(e=>e.transport?.vehicleId===food.id)).toHaveLength(1);
  });

  it('approaches the pickup physically, and reassigning one loaded vehicle preserves its edge/load and all other vehicle fields',()=>{
    const s=orderFixture(),v=buy(s,'donkey',A),other=buy(s,'runner',WOOD);
    order(s,v,FARM,A,'food',false);order(s,other,WOOD,B,'wood',true);
    expect(v.state).toBe('to_origin');expect(v.cargoAmount).toBe(0);
    until(s,()=>v.state==='loading');
    expect(v.pos).toEqual(FARM);expect(v.cargoAmount).toBe(0);
    until(s,()=>v.state==='to_destination'&&v.edgeProgress>.25);
    const prior=structuredClone(v),unrelated=structuredClone(other);
    const bad=s.assignOrder(v.id,{origin:WOOD,destination:B,cargo:'wood',repeat:false});
    expect(bad.ok).toBe(false);expect(v).toEqual(prior);expect(other).toEqual(unrelated);
    order(s,v,FARM,B,'food',false);
    expect(v.pos).toEqual(prior.pos);expect(v.nextPos).toEqual(prior.nextPos);
    expect(v.edgeProgress).toBe(prior.edgeProgress);expect(v.cargoOrigin).toEqual(FARM);
    expect(v.cargoAmount).toBe(prior.cargoAmount);expect(other).toEqual(unrelated);
    const ownEarned=v.totalEarned;
    until(s,()=>v.tripsCompleted===1);
    expect(v.pos).toEqual(B);expect(v.state).toBe('idle');
    expect(v.totalEarned-ownEarned).toBe(proceeds('food',prior.cargoAmount,3,
      // Destination surplus may have changed after a month; no other payout is accepted.
      s.state.cities[1].foodLastSurplus<SIM_CONFIG.URGENT_FOOD_THRESHOLD?SIM_CONFIG.URGENT_FOOD_BONUS:1));
    const payment=events(s).find(e=>e.transport?.vehicleId===v.id);
    expect(payment?.coord).toEqual(B);expect(payment?.transport?.units).toBe(prior.cargoAmount);
    expect(s.state.cities[0].totalDeliveriesReceived).toBe(0);
  });

  it('valid delivery but disconnected pickup is visibly blocked and recovers without premature loading/payment',()=>{
    const s=orderFixture(),v=buy(s,'runner',APPROACH);
    order(s,v,FARM,A,'food',false);
    expect(v.state).toBe('blocked');expect(v.blockedReason).toMatch(/pickup/);
    s.step(3);expect(v.cargoAmount).toBe(0);expect(s.state.metrics.totalRevenue).toBe(0);expect(events(s)).toHaveLength(0);
    expect(s.connectHexes(APPROACH,A).ok).toBe(true);
    expect(v.state).toBe('to_origin');expect(v.blockedReason).toBeNull();
    until(s,()=>v.tripsCompleted===1);expect(v.pos).toEqual(A);
  });

  it('a broken route after loading stops payment, preserves the load/position, and resumes on repair',()=>{
    const s=orderFixture(),v=buy(s,'donkey',FARM);order(s,v,FARM,A,'food');
    until(s,()=>v.state==='to_destination'&&v.edgeProgress>.2);
    const progress=v.edgeProgress,units=v.cargoAmount,d=directionBetween(FARM,A);
    s.getTile(FARM)!.roadMask&=~(1<<d);s.getTile(A)!.roadMask&=~(1<<oppositeDir(d));
    s.step(.025);expect(v.state).toBe('blocked');expect(v.blockedReason).toMatch(/road link/);
    s.step(2);expect(v.edgeProgress).toBe(progress);expect(v.cargoAmount).toBe(units);
    expect(s.state.metrics.totalRevenue).toBe(0);expect(events(s)).toHaveLength(0);
    expect(s.connectHexes(FARM,A).ok).toBe(true);
    expect(v.edgeProgress).toBe(progress);expect(v.state).toBe('to_destination');
    until(s,()=>v.tripsCompleted===1);expect(events(s)).toHaveLength(1);expect(v.totalEarned).toBe(proceeds('food',units));
  });

  it('station staging does not pay, and a separate transporter carrying the staged units to a city pays once',()=>{
    const s=orderFixture(),first=buy(s,'donkey',FARM),second=buy(s,'donkey',RELAY);
    order(s,first,FARM,RELAY,'food');
    until(s,()=>first.state==='idle');
    const staged=s.getTile(RELAY)!.stockpile.food;
    expect(staged).toBe(10);expect(first.tripsCompleted).toBe(1);expect(first.totalEarned).toBe(0);
    expect(events(s)).toHaveLength(0);expect(s.state.metrics.totalDeliveries).toBe(0);
    expect(s.state.cities[0].totalDeliveriesReceived).toBe(0);
    expect(s.state.recentEvents.find(e=>e.transport?.vehicleId===first.id)?.transport?.units).toBe(staged);
    order(s,second,RELAY,A,'food');
    until(s,()=>second.cargoAmount>0);
    expect(s.getTile(RELAY)!.stockpile.food).toBe(0);expect(second.cargoAmount).toBe(staged);
    expect(s.state.metrics.totalRevenue).toBe(0);
    until(s,()=>second.tripsCompleted===1);
    expect(events(s)).toHaveLength(1);expect(events(s)[0].transport).toEqual({vehicleId:second.id,cargo:'food',units:staged,credits:s.state.cargoHistory[0].credits});
    expect(first.totalEarned).toBeGreaterThan(0);expect(second.totalEarned+first.totalEarned).toBe(s.state.metrics.totalRevenue);expect(s.state.cities[0].totalDeliveriesReceived).toBe(staged);
  });
  it('a partially full relay waits without counting another trip or paying, then completes exactly once',()=>{
    const s=orderFixture(),v=buy(s,'donkey',FARM);
    s.getTile(RELAY)!.stockpile.food=SIM_CONFIG.MAX_TILE_STOCKPILE-2;
    order(s,v,FARM,RELAY,'food');
    until(s,()=>v.state==='unloading'&&v.cargoAmount===8);
    expect(v.tripsCompleted).toBe(0);expect(s.getTile(RELAY)!.stockpile.food).toBe(SIM_CONFIG.MAX_TILE_STOCKPILE);
    s.step(1.2);expect(v.cargoAmount).toBe(8);expect(events(s)).toHaveLength(0);
    // Another real vehicle frees enough space by loading.
    const collector=buy(s,'donkey',RELAY);order(s,collector,RELAY,A,'food');
    until(s,()=>v.state==='idle');
    expect(v.tripsCompleted).toBe(1);expect(v.totalEarned).toBe(0);
    expect(s.getTile(RELAY)!.stockpile.food).toBe(SIM_CONFIG.MAX_TILE_STOCKPILE-2);
    expect(s.state.metrics.totalRevenue).toBe(0);
  });

  it('invalid delivery routes are rejected atomically, never replacing a valid order',()=>{
    const s=orderFixture(),v=buy(s,'donkey',FARM);
    order(s,v,FARM,A,'food');
    const before=structuredClone(v);
    // The city-to-city route is disconnected for this test.
    s.getTile(MID)!.roadMask=0;
    expect(s.assignOrder(v.id,{origin:FARM,destination:B,cargo:'food',repeat:true}).ok).toBe(false);
    expect(v).toEqual(before);expect(events(s)).toHaveLength(0);
  });
});

describe('mail sourcing, validation and payment',()=>{
  it('monthly generation is at the City Halls only, based on population',()=>{
    const s=orderFixture(),a=s.getTile(A)!,b=s.getTile(B)!;
    const prior=[a.stockpile.mail,b.stockpile.mail],pop=s.state.cities.map(c=>c.population);
    s.step(SIM_CONFIG.SECONDS_PER_MONTH);
    expect(a.stockpile.mail).toBeCloseTo(prior[0]+pop[0]*SIM_CONFIG.MAIL_PER_POP);
    expect(b.stockpile.mail).toBeCloseTo(prior[1]+pop[1]*SIM_CONFIG.MAIL_PER_POP);
    for(const t of s.state.tiles.values())if(t.building!=='city_hall')expect(t.stockpile.mail).toBe(0);
  });
  it('rejects station/house sources, same-city and station destinations; loaded mail cannot be redirected to its actual originating city',()=>{
    const s=orderFixture(),v=buy(s,'runner',A);
    s.getTile(RELAY)!.stockpile.mail=10;s.getTile(HOUSE)!.stockpile.mail=2;
    for(const [origin,destination,reason] of [
      [RELAY,B,/City Hall/],[HOUSE,B,/City Hall/],[A,HOUSE,/different city/],
      [A,RELAY,/not a station/],[A,ADJACENT_STATION,/not a station/],
    ] as const){
      const res=s.assignOrder(v.id,{origin,destination,cargo:'mail',repeat:false});
      expect(res.ok).toBe(false);expect(res.reason).toMatch(reason);
    }
    s.step(1);expect(v.state).toBe('idle');expect(events(s)).toHaveLength(0);expect(s.state.metrics.totalRevenue).toBe(0);
    order(s,v,A,B,'mail');
    until(s,()=>v.cargoAmount>0);
    const snapshot=structuredClone(v), before=s.state.playerMoney;
    const invalid=s.assignOrder(v.id,{origin:B,destination:A,cargo:'mail',repeat:false});
    expect(invalid.ok).toBe(false);expect(invalid.reason).toMatch(/different city/);expect(v).toEqual(snapshot);
    until(s,()=>v.tripsCompleted===1);
    expect(v.pos).toEqual(B);expect(v.totalEarned).toBe(proceeds('mail',snapshot.cargoAmount,2));
    expect(s.state.playerMoney-before).toBe(v.totalEarned);
    expect(events(s)).toHaveLength(1);expect(events(s)[0].transport).toEqual({vehicleId:v.id,cargo:'mail',units:snapshot.cargoAmount,credits:[{vehicleId:v.id,amount:v.totalEarned}]});
    expect(s.state.cities[1].totalDeliveriesReceived).toBe(snapshot.cargoAmount);expect(s.state.cities[0].totalDeliveriesReceived).toBe(0);
  });
});

describe('current fleet unit economics and access',()=>{
  const kinds=(Object.keys(VEHICLE_DEFS) as VehicleKind[]).filter(k=>k!=='barge'&&k!=='sailboat');
  for(const kind of kinds){
    it(`${kind}: actual capacity, purchase, one payment and city contribution`,()=>{
      const s=orderFixture(kind==='ox_cart'?'cobble':'dirt');
      // This fixture unlocks Pack Saddles for cobble access, but the ox's
      // capacity must still be its own unmodified 45 units.
      if(kind==='handcart')s.state.playerTechsUnlocked.push('handcarts');
      const before=s.state.playerMoney,v=buy(s,kind,FARM),capacity=s.getCargoCapacity(kind,'food').units;
      expect(s.getVehicleCapacity(kind)).toBe(VEHICLE_DEFS[kind].capacity);
      expect(before-s.state.playerMoney).toBe(VEHICLE_DEFS[kind].cost);
      order(s,v,FARM,A,'food');
      const cash=s.state.playerMoney;
      until(s,()=>v.cargoAmount>0);
      expect(v.cargoAmount).toBe(capacity);expect(s.state.playerMoney).toBe(cash);
      expect(s.getTile(FARM)!.stockpile.food).toBe(80-capacity);
      until(s,()=>v.state==='idle');
      expect(v.tripsCompleted).toBe(1);expect(s.state.monthIndex).toBe(0);
      expect(v.totalEarned).toBe(proceeds('food',capacity));expect(s.state.playerMoney-cash).toBe(v.totalEarned);
      expect(events(s)).toHaveLength(1);expect(s.state.cities[0].totalDeliveriesReceived).toBe(capacity);
    });
  }
  it('Ox & Cart rejects a connected route with even one dirt tile; succeeds when all are cobble',()=>{
    const s=orderFixture('cobble'),v=buy(s,'ox_cart',FARM);
    // Endpoints are cobble, so only the middle route tile is incompatible.
    s.getTile(MID)!.roadSurface='dirt';
    expect(s.previewRoute(FARM,B,'ox_cart')).toBeNull();
    const res=s.assignOrder(v.id,{origin:FARM,destination:B,cargo:'food',repeat:false});
    expect(res.ok).toBe(false);expect(res.reason).toMatch(/Ox & Cart/);
    s.step(2);expect(v.state).toBe('idle');expect(s.state.metrics.totalRevenue).toBe(0);expect(events(s)).toHaveLength(0);
    expect(s.upgradeRoad(MID,'cobble').ok).toBe(true);
    order(s,v,FARM,B,'food');
    expect(s.previewRoute(FARM,B,'ox_cart')?.every(c=>s.getTile(c)!.roadSurface==='cobble')).toBe(true);
    until(s,()=>v.tripsCompleted===1);expect(v.totalEarned).toBeGreaterThan(0);
  });
  it('saddles and reinforced axles modify only the intended classes and actual loading uses upgraded capacity',()=>{
    const s=orderFixture();
    s.state.metrics.totalUnitsDelivered.wood=100; // prior terminal deliveries for research fixture
    expect(s.researchPlayerTech('pack_saddles').ok).toBe(true);
    s.state.playerTechsUnlocked.push('timber_bridges','surveying','warehousing');
    expect(s.researchPlayerTech('cobblestone_roads').ok).toBe(true);
    expect(s.researchPlayerTech('reinforced_axles').ok).toBe(true);
    for(const k of kinds){
      const expected=Math.round(VEHICLE_DEFS[k].capacity*(k==='donkey'||k==='horse'?SIM_CONFIG.PACK_SADDLES_CAPACITY_MULT:k==='horse_cart'?SIM_CONFIG.REINFORCED_AXLES_CAPACITY_MULT:1));
      expect(s.getVehicleCapacity(k)).toBe(expected);
    }
    const v=buy(s,'horse_cart',FARM);order(s,v,FARM,A,'food');
    until(s,()=>v.cargoAmount>0);expect(v.cargoAmount).toBe(s.getVehicleCapacity('horse_cart'));
    const money=s.state.playerMoney;
    s.step(SIM_CONFIG.SECONDS_PER_MONTH);
    expect(v.totalUpkeepPaid).toBeCloseTo(VEHICLE_DEFS.horse_cart.upkeepPerMonth*SIM_CONFIG.REINFORCED_AXLES_CART_UPKEEP_MULT);
    expect(s.state.playerMoney-money).toBeCloseTo(v.totalEarned-v.totalUpkeepPaid);
  });
});

describe('single-lane following',()=>{
  for(const surface of ['trail','dirt','bridge','cobble'] as const){
    it(`${surface}: ${surface==='cobble'?'permits overtaking':'prevents overtaking and backwards progress'}`,()=>{
      const s=orderFixture(surface==='bridge'?'dirt':surface);
      if(surface==='bridge'){
        // A real river crossing between two Hall tiles; endpoints stay land.
        const t=s.getTile(MID)!; t.terrain='river';t.elevation=0;t.roadSurface='bridge';
      }
      s.getTile(A)!.stockpile.mail=80;
      const slow=buy(s,'donkey',A);order(s,slow,A,B,'mail');
      until(s,()=>slow.state==='to_destination'&&slow.edgeProgress>.045);
      const fast=buy(s,'horse',A);order(s,fast,A,B,'mail');
      let passed=false,slowed=false,simultaneous=false;
      for(let i=0;i<2000&&fast.tripsCompleted===0;i++){
        const before=fast.edgeProgress,priorPos={...fast.pos},priorNext=fast.nextPos;
        const normal=priorNext?VEHICLE_DEFS.horse.speedHexPerSec*SIM_CONFIG.VEHICLE_SPEED_SCALE*.025/
          Math.max(SIM_CONFIG.MIN_EDGE_COST,edgeTraversalCost(s.getTile(priorPos)!,s.getTile(priorNext)!,fast.kind,s.state.playerTechsUnlocked)):0;
        s.step(.025);
        if(priorNext&&fast.nextPos&&hexEquals(priorPos,fast.pos)&&hexEquals(priorNext,fast.nextPos)){
          expect(fast.edgeProgress+1e-10).toBeGreaterThanOrEqual(before);
          if(fast.edgeProgress-before<normal-1e-8)slowed=true;
        }
        if(slow.nextPos&&fast.nextPos&&hexEquals(slow.pos,fast.pos)&&hexEquals(slow.nextPos,fast.nextPos)){
          simultaneous=true;
          if(fast.edgeProgress>slow.edgeProgress)passed=true;
        }
      }
      expect(simultaneous).toBe(true);expect(fast.tripsCompleted).toBe(1);
      expect(passed).toBe(surface==='cobble');
      if(surface!=='cobble')expect(slowed).toBe(true);
    });
  }
  it('equal-progress vehicles depart deterministically without deadlocking',()=>{
    const s=orderFixture('trail'),v1=buy(s,'runner',FARM),v2=buy(s,'runner',FARM);
    order(s,v1,FARM,A,'food');order(s,v2,FARM,A,'food');
    until(s,()=>v1.state==='to_destination'&&v2.state==='to_destination');
    expect(v1.edgeProgress).toBe(0);expect(v2.edgeProgress).toBe(0);
    s.step(.025);expect(v1.edgeProgress).toBeGreaterThan(0);expect(v2.edgeProgress).toBe(0);
    until(s,()=>v1.tripsCompleted===1&&v2.tripsCompleted===1);
    expect(events(s)).toHaveLength(2);
  });
});
