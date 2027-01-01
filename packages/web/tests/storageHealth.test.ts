import {describe,it,expect,vi} from 'vitest';
import {getStorageHealth,requestSaveProtection,storageHealthLabel} from '../src/ui/storageHealth.js';
describe('storage health',()=>{
  it('handles unavailable, malformed and rejected APIs without preventing saves',async()=>{
    expect(await getStorageHealth()).toEqual({persistence:'unavailable'});
    const reject=vi.fn().mockRejectedValue(new Error('denied'));
    expect(await getStorageHealth({estimate:reject,persisted:reject})).toEqual({persistence:'unavailable'});
    expect(await requestSaveProtection({persist:reject})).toBe('unavailable');
    expect(await getStorageHealth({estimate:async()=>({usage:-1,quota:Infinity})})).toEqual({persistence:'unavailable'});
  });
  it('shows origin estimates and never requests permission during a status check',async()=>{
    const persist=vi.fn().mockResolvedValue(true);
    const api={persisted:async()=>false,estimate:async()=>({usage:1024*1024,quota:1024*1024*20}),persist};
    const h=await getStorageHealth(api);
    expect(h).toEqual({persistence:'not-granted',usage:1048576,quota:20971520});
    expect(storageHealthLabel(h)).toContain('estimated quota');
    expect(persist).not.toHaveBeenCalled();
    expect(await requestSaveProtection(api)).toBe('granted');expect(persist).toHaveBeenCalledOnce();
    expect(await requestSaveProtection({persisted:async()=>true,persist})).toBe('granted');expect(persist).toHaveBeenCalledOnce();
  });
  it('reports denied persistence and missing APIs',async()=>{
    expect(await requestSaveProtection({persist:async()=>false})).toBe('not-granted');
    expect(await requestSaveProtection()).toBe('unavailable');
    expect(storageHealthLabel({persistence:'unavailable'})).toContain('estimate unavailable');
  });
});
