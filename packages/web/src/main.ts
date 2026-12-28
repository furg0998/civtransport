import './styles.css';
import { GameSimulation } from '@civtransport/sim';
import { AppController } from './ui/appController.js';
import { GameSession } from './ui/gameSession.js';
import { SpriteViewerController } from './ui/spriteViewer.js';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app mount');

const params = new URLSearchParams(window.location.search);
const isSpriteViewer = params.get('sprites') === '1';

if (isSpriteViewer) {
  const viewer = new SpriteViewerController(root);
  function frame(now: number): void {
    viewer.tick(now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} else if(params.get('debug')==='1') {
  const sim = new GameSimulation(42,undefined,{mode:params.get('conflict')==='1'?'conflict':undefined,coastal:params.get('coastal')==='1',discovery:params.get('debug')==='1'&&params.get('discovery')==='all'?'all':undefined,geography:params.get('geography')==='legacy'?'legacy':params.get('geography')==='regional-v2'?'regional-v2':params.get('geography')==='regional-v1'?'regional-v1':'waterways'});
  const controller = new AppController(root, sim);
  if (params.get('debug') === '1') {
    // Opt-in hook for evidence capture / perf checks (camera control, culling stats)
    (window as unknown as { __civ?: AppController }).__civ = controller;
  }

  let lastTime = performance.now();
  function frame(now: number): void {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    controller.tick(now / 1000, dt);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
} else {
  const session=new GameSession(root,undefined,params.get('coastal')==='1');
  let lastTime=performance.now();
  function frame(now:number):void {
    const dt=Math.min(.1,(now-lastTime)/1000);lastTime=now;
    session.tick(now/1000,dt);requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
