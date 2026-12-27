import {VEHICLE_DEFS,operatingTotals,type Vehicle,type VehicleKind,type ResourceKind} from '@civtransport/sim';

export type FleetStatus='Paused'|'Blocked'|'Idle'|'Working';
export type FleetSort='name'|'kind'|'status'|'load'|'trips'|'earned'|'profit';
export interface FleetFilters { search:string; kind:VehicleKind|''; status:FleetStatus|''; cargo:ResourceKind|'' }
export const fleetStatus=(v:Vehicle):FleetStatus=>v.paused?'Paused':v.state==='blocked'?'Blocked':v.state==='idle'?'Idle':'Working';
export function fleetRows(vehicles:readonly Vehicle[],filter:FleetFilters,sort:FleetSort,descending:boolean){
  const search=filter.search.trim().toLowerCase();
  const rows=vehicles.filter(v=>
    (!search||v.name.toLowerCase().includes(search))&&
    (!filter.kind||v.kind===filter.kind)&&(!filter.status||fleetStatus(v)===filter.status)&&
    (!filter.cargo||v.cargoKind===filter.cargo||v.order?.cargo===filter.cargo||
      v.cargoLots.some(l=>l.cargo===filter.cargo)||v.bargeOrder?.stops.some(s=>s.load.includes(filter.cargo as ResourceKind)||s.unload.includes(filter.cargo as ResourceKind)))
  ).map(v=>({vehicle:v,name:v.name,kind:VEHICLE_DEFS[v.kind].label,status:fleetStatus(v),
    load:v.cargoAmount,trips:v.tripsCompleted,earned:v.totalEarned,profit:operatingTotals(v).profit}));
  return rows.sort((a,b)=>{
    const av=a[sort],bv=b[sort];
    const result=typeof av==='number'&&typeof bv==='number'?av-bv:String(av).localeCompare(String(bv),undefined,{numeric:true});
    return (descending?-result:result)||a.vehicle.id.localeCompare(b.vehicle.id,undefined,{numeric:true});
  });
}
