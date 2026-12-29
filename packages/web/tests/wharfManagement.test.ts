import {emptyCargoStock,describe,it,expect} from 'vitest';
import {GameSimulation,recordWharfTransfer,type ResourceKind,type HexTile} from '@civtransport/sim';
import {wharfCargoPiles,drawWharf} from '../src/renderer/waterArt.js';
import {wharfDetailsHtml} from '../src/ui/wharfDetails.js';
import {terrainCacheKey} from '../src/renderer/terrainCache.js';

const stock=(food=0,wood=0,stone=0,mail=0)=>emptyCargoStock({food,wood,stone,mail});
describe('dynamic wharf art and details',()=>{
  it('draws more stacks for accumulated cargo and each occupied type; never beyond twelve',()=>{
    expect(wharfCargoPiles(stock())).toEqual([]);
    expect(wharfCargoPiles(stock(0,1))).toEqual(['wood']);
    expect(wharfCargoPiles(stock(0,40))).toHaveLength(4);
    expect(wharfCargoPiles(stock(0,120))).toHaveLength(12);
    const mixed=wharfCargoPiles(stock(1,90,28,1));
    expect(mixed).toHaveLength(12);expect(new Set(mixed)).toEqual(new Set<ResourceKind>(['food','wood','stone','mail']));
    expect(mixed.filter(c=>c==='wood').length).toBeGreaterThan(mixed.filter(c=>c==='stone').length);
    expect(wharfCargoPiles(stock(0,10,0,1))).toEqual(['wood','mail']);
    expect(wharfCargoPiles(stock(120,120,120,120))).toHaveLength(12);
  });
  it('renders cargo-specific shapes in the dynamic layer on every dock orientation without altering geometry',()=>{
    const s=new GameSimulation(42,undefined,{discovery:'all'}),tile=[...s.state.tiles.values()].find(t=>s.previewWharf(t).ok)!;s.buildWharf(tile);
    const copy={...tile,stockpile:stock()} as HexTile;
    const cache=terrainCacheKey([copy]);let calls:{color:string;coords:number[]}[]=[];
    const ctx={fillStyle:'',save(){},restore(){},translate(){},rotate(){},fillRect(...coords:number[]){calls.push({color:this.fillStyle,coords});}} as unknown as CanvasRenderingContext2D;
    for(let dir=0;dir<6;dir++){
      copy.dockEdge=dir;copy.stockpile=stock();calls=[];drawWharf(ctx,copy);const empty=calls.length;
      copy.stockpile=stock(30,30,30,30);calls=[];drawWharf(ctx,copy);
      expect(calls.length).toBeGreaterThan(empty+30);
      expect(calls.every(c=>c.coords.every(Number.isFinite))).toBe(true);
      expect(calls.some(c=>c.color==='#dda653')).toBe(true);
      expect(calls.some(c=>c.color==='#b47c44')).toBe(true);
      expect(calls.some(c=>c.color==='#b1b7b2')).toBe(true);
      expect(calls.some(c=>c.color==='#deccaa')).toBe(true);
    }
    expect(terrainCacheKey([copy])).toBe(cache);
  });
  it('shows actual stock and incoming/outgoing counts, signed net and last/current month',()=>{
    const s=new GameSimulation(42,undefined,{discovery:'all'}),tile=[...s.state.tiles.values()].find(t=>s.previewWharf(t).ok)!;s.buildWharf(tile);
    tile.stockpile.wood=36;recordWharfTransfer(s.state,tile,'incoming','wood',48);recordWharfTransfer(s.state,tile,'outgoing','wood',12);
    const current=wharfDetailsHtml(s,tile);expect(current).toContain('36/120');expect(current).toContain('48 / 12');expect(current).toContain('+36 · accumulating');expect(current).toContain('This month so far');
    s.step(12);recordWharfTransfer(s.state,tile,'outgoing','wood',10);tile.stockpile.wood-=10;
    const last=wharfDetailsHtml(s,tile);expect(last).toContain('Last month');expect(last).toContain('26/120');expect(last).toContain('48 / 12');expect(last).toContain('0 / 10');
  });
});
