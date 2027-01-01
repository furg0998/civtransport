export const AUTOSAVE_SECONDS=60;
/** One detached capture per in-flight write, with dirty epochs and wall-clock
 * active time (not simulation speed or frame dt). A failed auto save waits
 * another interval, while explicit requests can retry immediately. */
export class SaveScheduler<T> {
  private dirty=0;private committed=0;private elapsed=0;private lastTime:number|null=null;private wasActive=false;
  private flight:Promise<T>|null=null;private lastResult:T|undefined;private timer:ReturnType<typeof setTimeout>|null=null;private disposed=false;
  constructor(private readonly save:(copyName?:string)=>Promise<T>,private readonly onError:(e:unknown)=>void,private readonly onSaved:(m:T)=>void=()=>{},private readonly interval=AUTOSAVE_SECONDS){}
  markDirty(){if(!this.disposed)this.dirty++;}
  get isDirty(){return this.dirty!==this.committed;}
  get saving(){return this.flight!==null;}
  tick(now:number,active:boolean){
    if(this.disposed)return;
    if(active){this.markDirty();if(this.wasActive&&this.lastTime!==null)this.elapsed+=Math.max(0,now-this.lastTime);}
    this.lastTime=now;this.wasActive=active;
    if(active&&this.elapsed>=this.interval&&this.isDirty&&!this.flight&&this.timer===null){
      this.elapsed=0;
      this.timer=setTimeout(()=>{this.timer=null;if(!this.disposed&&this.wasActive)void this.request().catch(this.onError);},0);
    }
  }
  /** Visibility transitions are best effort. No pagehide/unload success promise. */
  hidden(){this.wasActive=false;this.lastTime=null;if(this.isDirty&&!this.disposed)void this.request().catch(this.onError);}
  async request(force=false,copyName?:string):Promise<T|undefined>{
    if(this.disposed)return;
    if(this.timer!==null){clearTimeout(this.timer);this.timer=null;}
    if(this.flight){
      const old=this.flight;
      let failed=false;try{await old;}catch(e){if(!force)throw e;failed=true;}
      if(this.disposed)return;
      // An automatic caller only needs a later capture if state changed;
      // an explicit copy is always a new named slot.
      return this.request(force&&(copyName!==undefined||this.isDirty||failed),copyName);
    }
    if(!force&&!this.isDirty&&copyName===undefined)return this.lastResult;
    const captured=this.dirty;
    const flight=Promise.resolve().then(()=>{if(this.disposed)throw new Error('Save session ended.');return this.save(copyName);});
    this.flight=flight;this.elapsed=0;
    try{
      const result=await flight;
      this.committed=captured;this.lastResult=result;if(!this.disposed)this.onSaved(result);return result;
    }finally{if(this.flight===flight)this.flight=null;}
  }
  dispose(){this.disposed=true;if(this.timer!==null){clearTimeout(this.timer);this.timer=null;}}
}
