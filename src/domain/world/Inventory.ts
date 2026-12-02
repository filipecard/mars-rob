import {
  ITEM_KINDS,
  ITEM_STACK_LIMITS,
  noItems,
  type ItemCounts,
  type ItemKind,
} from './Item.js';

// Os itens um a um, na ordem de ITEM_KINDS.
export function listItems(counts: ItemCounts): ItemKind[] {
  return ITEM_KINDS.flatMap((kind) =>
    Array.from({ length: counts[kind] }, () => kind),
  );
}

// Cada tipo de item ocupa tantos espaços quanto precisar de pilhas.
export class Inventory {
  #capacity: number;
  readonly #counts: ItemCounts;

  constructor(capacity: number, counts: Partial<ItemCounts> = {}) {
    if (!Number.isInteger(capacity) || capacity < 0) {
      throw new RangeError('A capacidade deve ser um inteiro >= 0');
    }
    this.#capacity = capacity;
    this.#counts = { ...noItems(), ...counts };
    if (this.used > capacity) {
      throw new RangeError('Os itens não cabem na capacidade');
    }
  }

  get capacity(): number {
    return this.#capacity;
  }

  get used(): number {
    return ITEM_KINDS.reduce(
      (total, kind) => total + this.#slots(kind, this.#counts[kind]),
      0,
    );
  }

  get isEmpty(): boolean {
    return this.used === 0;
  }

  counts(): ItemCounts {
    return { ...this.#counts };
  }

  count(kind: ItemKind): number {
    return this.#counts[kind];
  }

  list(): ItemKind[] {
    return listItems(this.#counts);
  }

  fits(kind: ItemKind): boolean {
    return this.fitsCount(kind, 1);
  }

  fitsCount(kind: ItemKind, count: number): boolean {
    return (
      Number.isInteger(count) &&
      count >= 0 &&
      this.used -
        this.#slots(kind, this.#counts[kind]) +
        this.#slots(kind, this.#counts[kind] + count) <=
        this.#capacity
    );
  }

  fitsItems(items: Partial<ItemCounts>): boolean {
    return (
      ITEM_KINDS.reduce(
        (total, kind) =>
          total + this.#slots(kind, this.#counts[kind] + (items[kind] ?? 0)),
        0,
      ) <= this.#capacity
    );
  }

  #slots(kind: ItemKind, count: number): number {
    return Math.ceil(count / ITEM_STACK_LIMITS[kind]);
  }

  add(kind: ItemKind): boolean {
    if (!this.fits(kind)) {
      return false;
    }
    this.#counts[kind]++;
    return true;
  }

  grow(amount: number): void {
    this.#capacity += amount;
  }

  has(items: Partial<ItemCounts>): boolean {
    return ITEM_KINDS.every((kind) => this.#counts[kind] >= (items[kind] ?? 0));
  }

  // O que falta para ter `items` (zerado no que já tem)
  missing(items: Partial<ItemCounts>): ItemCounts {
    const result = noItems();
    for (const kind of ITEM_KINDS) {
      result[kind] = Math.max(0, (items[kind] ?? 0) - this.#counts[kind]);
    }
    return result;
  }

  // Tira os itens; devolve false (sem tirar nada) se faltar algum
  take(items: Partial<ItemCounts>): boolean {
    if (!this.has(items)) {
      return false;
    }
    for (const kind of ITEM_KINDS) {
      this.#counts[kind] -= items[kind] ?? 0;
    }
    return true;
  }

  clear(): ItemCounts {
    const removed = this.counts();
    for (const kind of ITEM_KINDS) this.#counts[kind] = 0;
    return removed;
  }

  // Passa para `other` tudo o que couber.
  // Devolve quantos itens passaram.
  transferTo(other: Inventory): number {
    let moved = 0;
    for (const kind of ITEM_KINDS) {
      while (this.#counts[kind] > 0 && other.add(kind)) {
        this.#counts[kind]--;
        moved++;
      }
    }
    return moved;
  }
}
