/**
 * Fixed-capacity object pool. Entities are reused instead of allocated so the
 * hot loop does not create garbage, keeping 150+ simultaneous objects at 60fps.
 *
 * `item.active` is the single source of truth for whether a slot is in use: game
 * code retires objects by simply setting `active = false` (killed enemies, spent
 * bullets, expired particles...), so the pool must never keep a separate free list
 * that those writes would bypass. An earlier version did, and every retired object
 * leaked out of it: after ~150 enemy spawns `acquire()` returned null forever, every
 * new enemy overwrote slot 0 (monsters "entered and vanished") and bullets/effects
 * stopped spawning. `acquire()` now scans for an inactive slot from a rotating cursor.
 */
export class Pool<T extends { active: boolean }> {
  readonly items: T[] = [];
  private cursor = 0;

  /**
   * @param capacity initial number of pooled objects
   * @param maxCapacity when larger than `capacity`, the pool grows on demand up to
   *   this size instead of failing (used for gameplay-critical objects like enemies).
   */
  constructor(
    private factory: () => T,
    capacity: number,
    private maxCapacity = capacity,
  ) {
    for (let i = 0; i < capacity; i++) {
      const item = factory();
      item.active = false;
      this.items.push(item);
    }
  }

  acquire(): T | null {
    const n = this.items.length;
    for (let k = 0; k < n; k++) {
      const i = (this.cursor + k) % n;
      const item = this.items[i];
      if (!item.active) {
        this.cursor = (i + 1) % n;
        item.active = true;
        return item;
      }
    }
    if (n < this.maxCapacity) {
      const item = this.factory();
      item.active = true;
      this.items.push(item);
      return item;
    }
    return null;
  }

  release(item: T): void {
    item.active = false;
  }

  get activeCount(): number {
    let c = 0;
    for (let i = 0; i < this.items.length; i++) if (this.items[i].active) c++;
    return c;
  }

  forEachActive(fn: (item: T) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.active) fn(item);
    }
  }
}
