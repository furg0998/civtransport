import { describe, expect, it } from 'vitest';
import { MapGestures, transformCamera } from '../src/ui/mapGestures.js';

const p = (x: number, y: number) => ({ x, y });

describe('map pointer gestures', () => {
  it('accepts a tap with slight touch jitter, but not a right/middle click', () => {
    const g = new MapGestures();
    g.start(1, p(100, 100), 9, true);
    expect(g.move(1, p(104, 104))).toBeNull();
    expect(g.end(1, p(104, 105))).toEqual(p(104, 105));
    g.start(2, p(100, 100), 5, false);
    expect(g.end(2, p(100, 100))).toBeNull();
    expect(g.active).toBe(false);
  });

  it('pans after the threshold and never taps after dragging back to the start', () => {
    const g = new MapGestures();
    g.start(1, p(10, 10), 9, true);
    expect(g.move(1, p(15, 10))).toBeNull();
    expect(g.move(1, p(22, 10))).toEqual({ from: p(10, 10), to: p(22, 10), scale: 1 });
    expect(g.move(1, p(10, 10))).toEqual({ from: p(22, 10), to: p(10, 10), scale: 1 });
    expect(g.end(1, p(10, 10))).toBeNull();
  });

  it('suppresses taps on the release of either pinch finger, including a stationary two-finger touch', () => {
    const g = new MapGestures();
    g.start(1, p(100, 100), 9, true);
    g.start(2, p(150, 100), 9, true);
    expect(g.move(2, p(200, 100))).toEqual({ from: p(125, 100), to: p(150, 100), scale: 2 });
    expect(g.end(2, p(200, 100))).toBeNull();
    expect(g.move(1, p(90, 80))).toEqual({ from: p(100, 100), to: p(90, 80), scale: 1 });
    expect(g.end(1, p(90, 80))).toBeNull();
    g.start(1, p(10, 10), 9, true);
    g.start(2, p(20, 10), 9, true);
    expect(g.end(1, p(10, 10))).toBeNull();
    expect(g.end(2, p(20, 10))).toBeNull();
    g.start(1, p(1, 1), 9, true);
    expect(g.end(1, p(1, 1))).toEqual(p(1, 1));
  });

  it('cancels on lost capture/blur and suppresses a release beyond the slop even without move events', () => {
    const g = new MapGestures();
    g.start(1, p(0, 0), 9, true);
    expect(g.end(1, p(0, 0), true)).toBeNull();
    g.start(2, p(0, 0), 9, true);
    expect(g.end(2, p(20, 0))).toBeNull();
    g.start(3, p(0, 0), 9, true);
    g.reset();
    expect(g.end(3, p(0, 0))).toBeNull();
    expect(g.active).toBe(false);
  });

  it('keeps the camera finite when fingers coincide and ignores extra fingers', () => {
    const g = new MapGestures();
    g.start(1, p(10, 10), 9, true);
    g.start(2, p(10, 10), 9, true);
    g.start(3, p(50, 50), 9, true);
    expect(g.move(3, p(60, 60))).toBeNull();
    expect(g.move(2, p(20, 10))?.scale).toBe(10);
    expect(g.move(2, p(10, 10))?.scale).toBe(0.1);
  });
});

describe('camera gesture transforms', () => {
  const viewport = p(400, 800);
  it('moves the world with the finger in screen pixels at any zoom', () => {
    expect(transformCamera({ x: 2, y: 4, zoom: 2 }, viewport,
      { from: p(50, 80), to: p(70, 120), scale: 1 }, 0.45, 4)).toEqual({ x: -8, y: -16, zoom: 2 });
  });
  it('keeps the original world point beneath the moving pinch midpoint, even at zoom limits', () => {
    const camera = { x: 10, y: 20, zoom: 1.3 };
    const from = p(100, 200), to = p(140, 260);
    for (const scale of [0.001, 1.6, 100]) {
      const next = transformCamera(camera, viewport, { from, to, scale }, 0.45, 4);
      expect(next.zoom).toBe(Math.max(.45, Math.min(4, camera.zoom * scale)));
      expect((from.x - 200) / camera.zoom + camera.x).toBeCloseTo((to.x - 200) / next.zoom + next.x);
      expect((from.y - 400) / camera.zoom + camera.y).toBeCloseTo((to.y - 400) / next.zoom + next.y);
    }
  });
});
