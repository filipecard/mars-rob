import { keyOf } from '../value-objects/Obstacle.js';
import { Position } from '../value-objects/Position.js';
import { isLooseItem, itemFromSave, type ItemKind } from './Item.js';
import type { Terrain } from './Terrain.js';

interface GroundItemsSnapshot {
  items: { x: number; y: number; item: ItemKind }[];
  miningDrops?: { x: number; y: number; items: ItemKind[] }[];
}

export class GroundItems {
  readonly #items = new Map<string, ItemKind>();
  readonly #drops = new Map<string, ItemKind[]>();

  constructor(
    private readonly terrain: Pick<
      Terrain,
      'min' | 'max' | 'contains' | 'isBlocked'
    >,
  ) {}

  restore(snapshot: GroundItemsSnapshot): void {
    for (const { x, y, item } of snapshot.items) {
      const restored = itemFromSave(item);
      if (restored !== undefined) this.#items.set(keyOf({ x, y }), restored);
    }
    for (const { x, y, items } of snapshot.miningDrops ?? []) {
      this.#drops.set(keyOf({ x, y }), [...items]);
    }
  }

  snapshot(): GroundItemsSnapshot {
    return {
      items: [...this.#items].map(([key, item]) => {
        const [x = 0, y = 0] = key.split(',').map(Number);
        return { x, y, item };
      }),
      ...(this.#drops.size === 0
        ? {}
        : {
            miningDrops: [...this.#drops].map(([key, items]) => {
              const [x = 0, y = 0] = key.split(',').map(Number);
              return { x, y, items: [...items] };
            }),
          }),
    };
  }

  get count(): number {
    return (
      this.#items.size +
      [...this.#drops.values()].reduce(
        (count, items) => count + items.length,
        0,
      )
    );
  }

  removeLoose(position: Position): void {
    this.#items.delete(keyOf(position));
  }

  hasLoose(position: Position): boolean {
    return this.#items.has(keyOf(position));
  }

  *loosePositions(kind: ItemKind): IterableIterator<{ x: number; y: number }> {
    for (const [key, item] of this.#items) {
      if (item !== kind) continue;
      const [x = 0, y = 0] = key.split(',').map(Number);
      yield { x, y };
    }
  }

  itemAt(position: Position): ItemKind | null {
    const key = keyOf(position);
    return this.#items.get(key) ?? this.#drops.get(key)?.[0] ?? null;
  }

  itemsAt(position: Position): ItemKind[] {
    const key = keyOf(position);
    const item = this.#items.get(key);
    const drops = this.#drops.get(key) ?? [];
    return item === undefined ? [...drops] : [item, ...drops];
  }

  takeItem(position: Position, selection?: ItemKind | number): ItemKind | null {
    const key = keyOf(position);
    const item = this.#items.get(key);
    if (
      item !== undefined &&
      (selection === undefined || selection === item || selection === 0)
    ) {
      this.#items.delete(key);
      return item;
    }
    const drops = this.#drops.get(key);
    if (drops === undefined) return null;
    const index =
      typeof selection === 'number'
        ? selection - (item === undefined ? 0 : 1)
        : selection === undefined
          ? 0
          : drops.indexOf(selection);
    if (!Number.isInteger(index) || index < 0 || index >= drops.length)
      return null;
    const [extracted] = drops.splice(index, 1);
    if (drops.length === 0) this.#drops.delete(key);
    return extracted ?? null;
  }

  dropItem(position: Position, item: ItemKind): void {
    const key = keyOf(position);
    const drops = this.#drops.get(key);
    if (drops === undefined) this.#drops.set(key, [item]);
    else drops.push(item);
  }

  // Põe o item numa casa livre e sem item; devolve se conseguiu
  placeItem(position: Position, item: ItemKind): boolean {
    if (
      !isLooseItem(item) ||
      !this.terrain.contains(position) ||
      this.terrain.isBlocked(position) ||
      this.itemAt(position) !== null
    ) {
      return false;
    }
    this.#items.set(keyOf(position), item);
    return true;
  }

  // Deposita os itens em casas livres, sem alterar a lista se não couberem todos.
  placeItemsNearby(
    center: Position,
    items: readonly ItemKind[],
    occupied: (position: Position) => boolean = () => false,
  ): boolean {
    const loose = items.filter(isLooseItem);
    if (loose.length === 0) return true;
    const cells: Position[] = [];
    for (let y = this.terrain.min; y <= this.terrain.max; y++) {
      for (let x = this.terrain.min; x <= this.terrain.max; x++) {
        const position = Position.create(x, y);
        if (
          !position.equals(center) &&
          !this.terrain.isBlocked(position) &&
          this.itemAt(position) === null &&
          !occupied(position)
        )
          cells.push(position);
      }
    }
    cells.sort(
      (a, b) =>
        Math.abs(a.x - center.x) +
          Math.abs(a.y - center.y) -
          (Math.abs(b.x - center.x) + Math.abs(b.y - center.y)) ||
        a.y - b.y ||
        a.x - b.x,
    );
    if (cells.length < loose.length) return false;
    for (const [index, cell] of cells.slice(0, loose.length).entries()) {
      const item = loose[index];
      if (item !== undefined) this.#items.set(keyOf(cell), item);
    }
    return true;
  }
}
