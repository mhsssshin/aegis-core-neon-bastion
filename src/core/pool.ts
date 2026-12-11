/**
 * Fixed-capacity object pool. Entities are reused instead of allocated so the
 * hot loop does not create garbage, keeping 150+ simultaneous objects at 60fps.
 */
export class Pool<T extends { active: boolean }> {
  readonly items: T[] = [];
  private free: T[] = [];

  constructor(private factory: () => T, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      const item = factory();
      item.active = false;
      this.items.push(item);
      this.free.push(item);
    }
  }

  acquire(): T | null {
    const item = this.free.pop();
    if (!item) return null;
    item.active = true;
    return item;
  }

  release(item: T): void {
    if (!item.active) return;
    item.active = false;
    this.free.push(item);
  }

  get activeCount(): number {
    return this.items.length - this.free.length;
  }

  forEachActive(fn: (item: T) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.active) fn(item);
    }
  }
}
