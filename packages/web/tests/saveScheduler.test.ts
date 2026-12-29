import {describe,it,expect,vi} from 'vitest';
import {SaveScheduler} from '../src/ui/saveScheduler.js';
describe('wall-clock autosave scheduler',()=>{
 it('saves once per active 60 seconds, not while paused or disposed',async()=>{
  vi.useFakeTimers();
  try{
   const write=vi.fn(async()=>1),error=vi.fn(),s=new SaveScheduler(write,error);
   s.tick(0,true);s.tick(59,true);await vi.runAllTimersAsync();expect(write).not.toHaveBeenCalled();
   s.tick(60,true);await vi.runAllTimersAsync();expect(write).toHaveBeenCalledTimes(1);
   s.tick(61,false);s.tick(200,false);await vi.runAllTimersAsync();expect(write).toHaveBeenCalledTimes(1);
   s.tick(201,true);s.tick(260,true);await vi.runAllTimersAsync();expect(write).toHaveBeenCalledTimes(1);
   s.tick(261,true);await vi.runAllTimersAsync();expect(write).toHaveBeenCalledTimes(2);
   s.tick(321,true);s.dispose();await vi.runAllTimersAsync();expect(write).toHaveBeenCalledTimes(2);
  }finally{vi.useRealTimers();}
 });
 it('keeps later changes dirty, serializes manual save after automatic write',async()=>{
  let finish!: (n:number)=>void;const write=vi.fn(()=>new Promise<number>(r=>{finish=r;}));
  const s=new SaveScheduler(write,vi.fn());s.markDirty();const first=s.request();await Promise.resolve();expect(write).toHaveBeenCalledTimes(1);
  s.markDirty();const second=s.request(true);finish(1);await first;await Promise.resolve();await Promise.resolve();
  expect(s.isDirty).toBe(true);expect(write).toHaveBeenCalledTimes(2);finish(2);expect(await second).toBe(2);expect(s.isDirty).toBe(false);
 });
 it('failure does not clear dirty progress; manual retry and copy work when paused',async()=>{
  const write=vi.fn().mockRejectedValueOnce(new Error('quota')).mockResolvedValue(1),s=new SaveScheduler(write,vi.fn());
  s.markDirty();await expect(s.request(true)).rejects.toThrow('quota');expect(s.isDirty).toBe(true);
  expect(await s.request(true)).toBe(1);expect(s.isDirty).toBe(false);
  await s.request(true,'Copy');expect(write).toHaveBeenLastCalledWith('Copy');
 });
});
