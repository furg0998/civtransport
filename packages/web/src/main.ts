import './styles.css';
import { GameSimulation } from '@civtransport/sim';
import { AppController } from './ui/appController.js';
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
} else {
  const sim = new GameSimulation(42, 8);
  const controller = new AppController(root, sim);

  let lastTime = performance.now();
  function frame(now: number): void {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    controller.tick(now / 1000, dt);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
