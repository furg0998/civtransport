import {describe,it,expect} from 'vitest';
import {GameSimulation,hexKey} from '@civtransport/sim';
import {createSavedGame} from '../src/ui/gameSave.js';
import {thumbnailProjection,boundedThumbnail,MAX_THUMBNAIL_BYTES,renderSaveThumbnail} from '../src/ui/saveThumbnail.js';
const view={camera:{x:0,y:0,zoom:1},speed:1,paused:false,tooltipsEnabled:true,showTransportBars:false};
describe('committed fog-safe map thumbnail',()=>{
 it('projects only discovered terrain and known city centres, ignoring arbitrary hidden changes',()=>{
  const game=createSavedGame(new GameSimulation(42,15),view),original=thumbnailProjection(game),copy=structuredClone(game);
  const hidden=copy.simulation.state.tiles.find(t=>!copy.simulation.state.discovered[hexKey(t)])!;
  hidden.terrain='mountain';hidden.roadMask=63;hidden.water={kind:'sea',mask:63,freshwater:false};hidden.building='city_hall';
  copy.simulation.state.cities.push({...copy.simulation.state.cities[0],id:'hidden',center:{q:hidden.q,r:hidden.r}});
  expect(thumbnailProjection(copy)).toStrictEqual(original);
  copy.simulation.state.discovered[hexKey(hidden)]=true;expect(thumbnailProjection(copy)).toHaveLength(original.length+1);
  expect(thumbnailProjection(copy).find(t=>t.q===hidden.q&&t.r===hidden.r)?.city).toBe(true);
 });
 it('bounds thumbnails and tolerates absent Canvas',()=>{
  expect(boundedThumbnail(new Blob([new Uint8Array(MAX_THUMBNAIL_BYTES+1)],{type:'image/png'}))).toBeUndefined();
  expect(boundedThumbnail(new Blob(['test'],{type:'image/svg+xml'}))).toBeUndefined();
  expect(renderSaveThumbnail(createSavedGame(new GameSimulation(42,15),view))).toBeUndefined();
 });
});
