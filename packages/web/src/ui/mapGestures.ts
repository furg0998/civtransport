export interface Point {
  x: number;
  y: number;
}

export interface CameraTransform {
  from: Point;
  to: Point;
  scale: number;
}

interface Contact {
  start: Point;
  point: Point;
  slop: number;
  canTap: boolean;
}

const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** A contact is either a tap or part of a camera gesture, never both. */
export class MapGestures {
  private contacts = new Map<number, Contact>();
  private moved = false;

  get active(): boolean { return this.contacts.size > 0; }
  get navigating(): boolean { return this.active && this.moved; }
  has(id: number): boolean { return this.contacts.has(id); }

  start(id: number, point: Point, slop: number, canTap: boolean): void {
    if (!this.active) this.moved = false;
    this.contacts.set(id, { start: point, point, slop, canTap });
    // Once a second finger joins, neither finger can select a tile on release.
    if (this.contacts.size > 1) this.moved = true;
  }

  move(id: number, point: Point): CameraTransform | null {
    const contact = this.contacts.get(id);
    if (!contact) return null;
    const previous = contact.point;
    const pair = Array.from(this.contacts.values()).slice(0, 2);
    if (pair.length === 2) {
      const [a, b] = pair;
      const from = midpoint(a.point, b.point);
      const span = distance(a.point, b.point);
      contact.point = point;
      if (contact !== a && contact !== b) return null;
      return {
        from,
        to: midpoint(a.point, b.point),
        // Coincident fingers must not produce an infinite or zero scale.
        scale: Math.max(1, distance(a.point, b.point)) / Math.max(1, span),
      };
    }

    contact.point = point;
    if (!this.moved && distance(contact.start, point) <= contact.slop) return null;
    const from = this.moved ? previous : contact.start;
    this.moved = true;
    return { from, to: point, scale: 1 };
  }

  end(id: number, point: Point, cancelled = false): Point | null {
    const contact = this.contacts.get(id);
    if (!contact) return null;
    if (cancelled || distance(contact.start, point) > contact.slop) this.moved = true;
    const tap = !this.moved && contact.canTap && this.contacts.size === 1 ? point : null;
    this.contacts.delete(id);
    return tap;
  }

  reset(): void {
    this.contacts.clear();
    this.moved = false;
  }
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

/** Keep the world point at the old gesture centre under the new gesture centre. */
export function transformCamera(
  camera: Camera, viewport: Point, gesture: CameraTransform, minZoom: number, maxZoom: number,
): Camera {
  const zoom = Math.max(minZoom, Math.min(maxZoom, camera.zoom * gesture.scale));
  const cx = viewport.x / 2;
  const cy = viewport.y / 2;
  return {
    zoom,
    x: camera.x + (gesture.from.x - cx) / camera.zoom - (gesture.to.x - cx) / zoom,
    y: camera.y + (gesture.from.y - cy) / camera.zoom - (gesture.to.y - cy) / zoom,
  };
}
