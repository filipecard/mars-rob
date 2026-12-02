import { shuffle, type Random } from '../services/random.js';
import { allFreeCellsConnected, corners, Grid } from '../value-objects/Grid.js';
import { keyOf, Obstacle, sideNeighbors } from '../value-objects/Obstacle.js';
import { Position } from '../value-objects/Position.js';
import { Inventory } from './Inventory.js';
import {
  RECIPES,
  type ColonySnapshot,
  type FarmPlot,
  type Seed,
} from './Colony.js';
import {
  isLooseItem,
  itemFromSave,
  type ItemCounts,
  type ItemKind,
} from './Item.js';
import type { CellSnapshot, Ground, Terrain } from './Terrain.js';
import { WAREHOUSE_PER_LEVEL } from './Upgrade.js';

// RN23, RN26, RN27: números do mundo. "Every" e "lifespan" iguais a 0 querem dizer "nunca".
export interface WorldSettings {
  // Pedras soltas no chão quando o mundo nasce
  stones: number;
  initialTrees: number;
  initialOres: number;
  // Em média, uma árvore (ou jazida) nova a cada N ticks
  treeEvery: number;
  oreEvery: number;
  maxTrees: number;
  maxOres: number;
  // A árvore ganha uma casa a cada N ticks, até treeMaxCells
  treeGrowEvery: number;
  treeMaxCells: number;
  // Árvore com 3 casas ou mais solta um galho em volta a cada N ticks
  branchEvery: number;
  // Ticks até a árvore cair (cada árvore vive entre 1x e 1,5x isso)
  treeLifespan: number;
  // Quantas vezes uma jazida pode ser minerada
  oreUses: number;
  // Capacidade inicial do armazém da base
  warehouse: number;
}

export const DEFAULT_WORLD_SETTINGS: WorldSettings = {
  stones: 40,
  initialTrees: 10,
  initialOres: 6,
  treeEvery: 40,
  oreEvery: 80,
  maxTrees: 20,
  maxOres: 10,
  treeGrowEvery: 30,
  treeMaxCells: 5,
  branchEvery: 20,
  treeLifespan: 400,
  oreUses: 3,
  warehouse: 10,
};

// Mundo parado: só a malha e a base (usado quando a frota recebe uma Grid pronta)
export const STATIC_WORLD_SETTINGS: WorldSettings = {
  stones: 0,
  initialTrees: 0,
  initialOres: 0,
  treeEvery: 0,
  oreEvery: 0,
  maxTrees: 0,
  maxOres: 0,
  treeGrowEvery: 0,
  treeMaxCells: 1,
  branchEvery: 0,
  treeLifespan: 0,
  oreUses: 3,
  warehouse: 10,
};

const PLACEMENT_ATTEMPTS = 30;
const RANDOM_BRANCH_EVERY = 20;
const RANDOM_BRANCH_CHANCE = 0.3;
const MAX_BRANCHES_PER_TREE = 2;
const BRANCH_RADIUS = 2;

interface Tree {
  cells: Position[];
  age: number;
  // 0: não cai
  lifespan: number;
  wood: 'log' | 'hardwood' | 'ancientWood';
}

interface Ore {
  position: Position;
  remaining: number;
  mineral: 'copper' | 'iron' | 'gold' | 'diamond';
}

export interface MineResult {
  item: ItemKind;
  // A jazida acabou (e deixou uma pedra no lugar)
  depleted: boolean;
}

// Para salvar e carregar (RN30)
export interface WorldSnapshot {
  ticks?: number;
  grid: { min: number; max: number; obstacles: [number, number][][] };
  settings: WorldSettings;
  trees: {
    cells: [number, number][];
    age: number;
    lifespan: number;
    wood?: Tree['wood'];
  }[];
  ores: { x: number; y: number; remaining: number; mineral?: Ore['mineral'] }[];
  minedRocks?: [number, number][];
  items: { x: number; y: number; item: ItemKind }[];
  warehouse: ItemCounts;
  warehouseLevel: number;
  specialGround?: { x: number; y: number; ground: SpecialGround }[];
  colony?: ColonySnapshot;
  miningDrops?: { x: number; y: number; items: ItemKind[] }[];
}

type SpecialGround = Exclude<Ground, 'free' | 'base' | 'rock' | 'tree' | 'ore'>;

// RN23–RN27: o mundo vivo sobre a malha fixa (as rochas). Tem a base, os itens no
// chão, as árvores e as jazidas, que mudam a cada tick. Implementa Terrain: é por
// ele que os robôs sabem o que bloqueia o caminho.
export class World implements Terrain {
  readonly grid: Grid;
  readonly settings: WorldSettings;
  // RN23: a base fica na origem
  readonly base = Position.origin();
  readonly warehouse: Inventory;
  readonly #random: Random;
  readonly #trees = new Set<Tree>();
  readonly #treeAt = new Map<string, Tree>();
  readonly #ores = new Map<string, Ore>();
  readonly #minedRocks = new Set<string>();
  readonly #items = new Map<string, ItemKind>();
  readonly #miningDrops = new Map<string, ItemKind[]>();
  readonly #specialGround = new Map<string, SpecialGround>();
  readonly #plots = new Map<string, FarmPlot>();
  readonly #wallPipes = new Set<string>();
  readonly #bridges = new Set<string>();
  readonly #researched = new Set<ItemKind>();
  #tutorial: number | null = null;
  #firstHarvest = false;
  #oxygen: { cells: Set<string>; areas: number } | undefined;
  #warehouseLevel = 0;
  #ticks = 0;

  private constructor(grid: Grid, settings: WorldSettings, random: Random) {
    this.grid = grid;
    this.settings = settings;
    this.#random = random;
    this.warehouse = new Inventory(settings.warehouse);
  }

  // Mundo novo: espalha as pedras, as árvores e as jazidas iniciais
  static create(
    grid: Grid,
    settings: WorldSettings = DEFAULT_WORLD_SETTINGS,
    random: Random = Math.random,
  ): World {
    const world = new World(grid, settings, random);
    world.#populate();
    return world;
  }

  // Mundo parado sobre uma malha pronta
  static of(grid: Grid): World {
    return new World(grid, STATIC_WORLD_SETTINGS, Math.random);
  }

  static restore(snapshot: WorldSnapshot, random: Random): World {
    const { min, max, obstacles } = snapshot.grid;
    const grid = Grid.create(
      min,
      max,
      obstacles.map((cells) => Obstacle.create(cells.map(toPosition))),
    );
    const world = new World(grid, snapshot.settings, random);
    world.#ticks = snapshot.ticks ?? 0;
    for (const [x, y] of snapshot.minedRocks ?? []) {
      world.#minedRocks.add(keyOf({ x, y }));
    }
    for (const tree of snapshot.trees) {
      world.#addTree({
        cells: tree.cells.map(toPosition),
        age: tree.age,
        lifespan: tree.lifespan,
        wood: tree.wood ?? 'log',
      });
    }
    for (const { x, y, remaining, mineral } of snapshot.ores) {
      const position = Position.create(x, y);
      world.#ores.set(keyOf(position), {
        position,
        remaining,
        mineral: mineral ?? 'iron',
      });
    }
    for (const { x, y, item } of snapshot.items) {
      const restored = itemFromSave(item);
      if (restored !== undefined) world.#items.set(keyOf({ x, y }), restored);
    }
    for (const { x, y, items } of snapshot.miningDrops ?? []) {
      world.#miningDrops.set(keyOf({ x, y }), [...items]);
    }
    for (const { x, y, ground } of snapshot.specialGround ?? []) {
      const key = keyOf({ x, y });
      world.#specialGround.set(key, ground === 'bridge' ? 'river' : ground);
      if (ground === 'bridge') world.#bridges.add(key);
    }
    if (snapshot.colony) {
      world.#tutorial = snapshot.colony.tutorial;
      world.#firstHarvest = snapshot.colony.firstHarvest;
      for (const item of snapshot.colony.researched)
        world.#researched.add(item);
      for (const [key, plot] of snapshot.colony.plots)
        world.#plots.set(key, { ...plot });
      for (const key of snapshot.colony.wallPipes ?? [])
        world.#wallPipes.add(key);
      for (const key of snapshot.colony.bridges ?? []) world.#bridges.add(key);
    }
    for (let level = 0; level < snapshot.warehouseLevel; level++) {
      world.upgradeWarehouse();
    }
    for (const [kind, count] of Object.entries(snapshot.warehouse)) {
      const item = itemFromSave(kind);
      if (item === undefined) continue;
      const quantity = kind === 'oxygenKit' ? Math.ceil(count / 8) : count;
      for (let i = 0; i < quantity; i++) {
        world.warehouse.add(item);
      }
    }
    return world;
  }

  snapshot(): WorldSnapshot {
    return {
      grid: {
        min: this.grid.min,
        max: this.grid.max,
        obstacles: this.grid.obstacles.map((obstacle) =>
          obstacle.cells.map(toPair),
        ),
      },
      settings: this.settings,
      ticks: this.#ticks,
      trees: [...this.#trees].map(({ cells, age, lifespan, wood }) => ({
        cells: cells.map(toPair),
        age,
        lifespan,
        wood,
      })),
      ores: [...this.#ores.values()].map(
        ({ position, remaining, mineral }) => ({
          x: position.x,
          y: position.y,
          remaining,
          mineral,
        }),
      ),
      minedRocks: [...this.#minedRocks].map((key) => {
        const [x = 0, y = 0] = key.split(',').map(Number);
        return [x, y] as [number, number];
      }),
      items: [...this.#items].map(([key, item]) => {
        const [x = 0, y = 0] = key.split(',').map(Number);
        return { x, y, item };
      }),
      warehouse: this.warehouse.counts(),
      warehouseLevel: this.#warehouseLevel,
      ...(this.#miningDrops.size === 0
        ? {}
        : {
            miningDrops: [...this.#miningDrops].map(([key, items]) => {
              const [x = 0, y = 0] = key.split(',').map(Number);
              return { x, y, items: [...items] };
            }),
          }),
      specialGround: [...this.#specialGround].map(([key, ground]) => {
        const [x = 0, y = 0] = key.split(',').map(Number);
        return { x, y, ground };
      }),
      ...(this.#tutorial === null
        ? {}
        : {
            colony: {
              tutorial: this.#tutorial,
              firstHarvest: this.#firstHarvest,
              researched: [...this.#researched],
              plots: [...this.#plots].map(([key, plot]) => [key, { ...plot }]),
              wallPipes: [...this.#wallPipes],
              bridges: [...this.#bridges],
            },
          }),
    };
  }

  get min(): number {
    return this.grid.min;
  }

  get max(): number {
    return this.grid.max;
  }

  get treeCount(): number {
    return this.#trees.size;
  }

  get oreCount(): number {
    return this.#ores.size;
  }

  get itemCount(): number {
    return (
      this.#items.size +
      [...this.#miningDrops.values()].reduce(
        (count, items) => count + items.length,
        0,
      )
    );
  }

  get warehouseLevel(): number {
    return this.#warehouseLevel;
  }

  contains(position: Position): boolean {
    return this.grid.contains(position);
  }

  isBlocked(position: Position): boolean {
    const key = keyOf(position);
    return (
      (this.grid.isBlocked(position) && !this.#minedRocks.has(key)) ||
      this.#treeAt.has(key) ||
      this.#ores.has(key) ||
      (this.#specialGround.get(key) === 'river' && !this.#bridges.has(key))
    );
  }

  describe(position: Position): CellSnapshot {
    const items = this.itemsAt(position);
    return {
      ground: this.#groundAt(position),
      item: items[0] ?? null,
      ...(items.length > 1 ? { items } : {}),
      ...(this.hasOxygen(position) ? { oxygen: true } : {}),
    };
  }

  movementCost(position: Position): number {
    const ground = this.#specialGround.get(keyOf(position));
    return ground === 'sand' ? 2 : ground === 'ice' ? 0 : 1;
  }

  startColony(): void {
    if (this.#tutorial !== null || this.min > -3 || this.max < 3) return;
    this.#tutorial = 0;
    for (let index = 0; index < 4; index++) this.warehouse.add('wheatSeed');
    for (let y = this.min; y <= this.max; y++) {
      const river = Position.create(1, y);
      if (this.contains(river)) this.#specialGround.set(keyOf(river), 'river');
    }
    const starterTree = [Position.create(-2, 2), Position.create(-2, 3)];
    const starterOre = Position.create(-1, 2);
    const reserved = [...starterTree, starterOre];
    for (let x = -3; x <= -1; x++) {
      for (let y = -1; y <= 1; y++) {
        reserved.push(Position.create(x, y));
      }
    }
    for (const cell of reserved) {
      const key = keyOf(cell);
      const tree = this.#treeAt.get(key);
      if (tree) this.#removeTree(tree);
      if (this.isRock(cell)) this.#minedRocks.add(key);
      this.#ores.delete(key);
      this.#specialGround.delete(key);
      this.#items.delete(key);
    }
    this.#addTree({ cells: starterTree, age: 0, lifespan: 0, wood: 'log' });
    this.#ores.set(keyOf(starterOre), {
      position: starterOre,
      remaining: 8,
      mineral: 'copper',
    });
    const supplies: ItemKind[] = [
      ...Array<ItemKind>(8).fill('branch'),
      ...Array<ItemKind>(7).fill('stone'),
      'wheatSeed',
      'wheatSeed',
    ];
    const queue = [this.base];
    const seen = new Set([keyOf(this.base)]);
    for (const cell of queue) {
      const item = supplies[0];
      if (item === undefined) break;
      if (
        !this.isBase(cell) &&
        !this.#starterPlot(cell) &&
        this.placeItem(cell, item)
      ) {
        supplies.shift();
      }
      for (const next of sideNeighbors(cell)) {
        if (
          this.contains(next) &&
          !this.isBlocked(next) &&
          !seen.has(keyOf(next))
        ) {
          seen.add(keyOf(next));
          queue.push(next);
        }
      }
    }
    const distantSeed = Position.create(2, 0);
    for (const cell of [distantSeed, ...sideNeighbors(distantSeed)]) {
      if (cell.x > 1 && this.placeItem(cell, 'beanSeed')) break;
    }
  }

  #starterPlot({ x, y }: Position): boolean {
    return this.#tutorial !== null && x >= -3 && x <= -1 && Math.abs(y) <= 1;
  }

  get colonyProgress() {
    if (this.#tutorial === null) return null;
    const irrigated = this.#irrigated();
    const irrigation = [...this.#plots.keys()].some((key) =>
      irrigated.has(key),
    );
    const oxygen = this.#oxygenAreas().areas;
    const food = this.warehouse.count('wheat') + this.warehouse.count('bean');
    return {
      tutorial: this.#tutorial,
      oxygen,
      bridge: this.#bridges.size > 0,
      irrigation,
      food,
      ready: this.#firstHarvest && oxygen >= 2 && irrigation && food >= 5,
    };
  }

  tutorialStep(step: number): void {
    if (this.#tutorial === step) this.#tutorial++;
  }

  knowsRecipe(recipe: (typeof RECIPES)[number]): boolean {
    return (
      recipe.research === undefined || this.#researched.has(recipe.research)
    );
  }

  research(item: ItemKind): boolean {
    if (
      this.#researched.has(item) ||
      !RECIPES.some((recipe) => recipe.research === item)
    )
      return false;
    if (!this.warehouse.take({ [item]: 1 })) return false;
    this.#researched.add(item);
    return true;
  }

  build(
    position: Position,
    ground: 'oxygen' | 'bridge' | 'pump' | 'pipe' | 'workbench',
  ): boolean {
    const current = this.#groundAt(position);
    if (!this.contains(position) || this.itemAt(position) !== null)
      return false;
    if (ground === 'pipe' && current === 'oxygen') {
      const key = keyOf(position);
      if (this.#wallPipes.has(key)) return false;
      this.#wallPipes.add(key);
      return true;
    }
    if (ground === 'bridge') {
      if (current !== 'river') return false;
      this.#bridges.add(keyOf(position));
      return true;
    }
    if (current !== 'free') return false;
    if (ground === 'pump' && !this.nearRiver(position)) return false;
    this.#specialGround.set(keyOf(position), ground);
    if (ground === 'oxygen') this.#oxygen = undefined;
    return true;
  }

  breakBridge(position: Position): boolean {
    return this.#bridges.delete(keyOf(position));
  }

  isWorkbench(position: Position): boolean {
    return this.#groundAt(position) === 'workbench';
  }

  hasOxygen(position: Position): boolean {
    return this.#oxygenAreas().cells.has(keyOf(position));
  }

  #oxygenAreas(): { cells: Set<string>; areas: number } {
    if (this.#oxygen) return this.#oxygen;
    const cells = new Set<string>();
    const seen = new Set<string>();
    let areas = 0;
    if ([...this.#specialGround.values()].includes('oxygen')) {
      for (let y = this.min; y <= this.max; y++) {
        for (let x = this.min; x <= this.max; x++) {
          const start = Position.create(x, y);
          if (seen.has(keyOf(start)) || this.#groundAt(start) === 'oxygen')
            continue;
          const queue = [start];
          seen.add(keyOf(start));
          let leaks = false;
          for (const cell of queue) {
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                const next = cell.translate(dx, dy);
                const key = keyOf(next);
                if (!this.contains(next)) leaks = true;
                else if (!seen.has(key) && this.#groundAt(next) !== 'oxygen') {
                  seen.add(key);
                  queue.push(next);
                }
              }
            }
          }
          if (!leaks) {
            areas++;
            for (const cell of queue) cells.add(keyOf(cell));
          }
        }
      }
    }
    this.#oxygen = { cells, areas };
    return this.#oxygen;
  }

  nearRiver(position: Position): boolean {
    return sideNeighbors(position).some((cell) => {
      const ground = this.#groundAt(cell);
      return ground === 'river' || ground === 'bridge';
    });
  }

  plotAt(position: Position): Readonly<FarmPlot> | undefined {
    return this.#plots.get(keyOf(position));
  }

  till(position: Position): boolean {
    const key = keyOf(position);
    if (
      this.#groundAt(position) !== 'free' ||
      !this.hasOxygen(position) ||
      this.#plots.has(key)
    )
      return false;
    this.#plots.set(key, { seed: null, moisture: 0, growth: 0 });
    return true;
  }

  sow(position: Position, seed: Seed): boolean {
    const plot = this.#plots.get(keyOf(position));
    if (!plot || plot.seed !== null) return false;
    plot.seed = seed;
    return true;
  }

  water(position: Position): boolean {
    const plot = this.#plots.get(keyOf(position));
    if (!plot || plot.moisture === 6) return false;
    plot.moisture = 6;
    return true;
  }

  harvest(position: Position): Seed | null {
    const plot = this.#plots.get(keyOf(position));
    if (!plot || plot.growth < 6 || plot.seed === null) return null;
    const { seed } = plot;
    plot.seed = null;
    plot.growth = 0;
    this.#firstHarvest = true;
    this.tutorialStep(6);
    return seed;
  }

  #irrigated(): Set<string> {
    const reached = new Set<string>();
    const queue = [...this.#specialGround]
      .filter(([key, ground]) => {
        if (ground !== 'pump') return false;
        const [x = 0, y = 0] = key.split(',').map(Number);
        return this.nearRiver(Position.create(x, y));
      })
      .map(([key]) => key);
    for (const position of queue) {
      const [x = 0, y = 0] = position.split(',').map(Number);
      for (const neighbor of sideNeighbors(Position.create(x, y))) {
        const key = keyOf(neighbor);
        if (reached.has(key)) continue;
        reached.add(key);
        if (this.#specialGround.get(key) === 'pipe' || this.#wallPipes.has(key))
          queue.push(key);
      }
    }
    return reached;
  }

  isBase(position: Position): boolean {
    return position.equals(this.base);
  }

  // --- itens (RN25)

  itemAt(position: Position): ItemKind | null {
    const key = keyOf(position);
    return this.#items.get(key) ?? this.#miningDrops.get(key)?.[0] ?? null;
  }

  itemsAt(position: Position): ItemKind[] {
    const key = keyOf(position);
    const item = this.#items.get(key);
    const drops = this.#miningDrops.get(key) ?? [];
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
    const drops = this.#miningDrops.get(key);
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
    if (drops.length === 0) this.#miningDrops.delete(key);
    return extracted ?? null;
  }

  dropItem(position: Position, item: ItemKind): void {
    const key = keyOf(position);
    const drops = this.#miningDrops.get(key);
    if (drops === undefined) this.#miningDrops.set(key, [item]);
    else drops.push(item);
  }

  // Põe o item numa casa livre e sem item; devolve se conseguiu
  placeItem(position: Position, item: ItemKind): boolean {
    if (
      !isLooseItem(item) ||
      !this.contains(position) ||
      this.isBlocked(position) ||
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
    for (let y = this.min; y <= this.max; y++) {
      for (let x = this.min; x <= this.max; x++) {
        const position = Position.create(x, y);
        if (
          !position.equals(center) &&
          !this.isBlocked(position) &&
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

  // --- jazidas (RN27)

  isOre(position: Position): boolean {
    return this.#ores.has(keyOf(position));
  }

  oreMineral(position: Position): Ore['mineral'] | null {
    return this.#ores.get(keyOf(position))?.mineral ?? null;
  }

  treeWood(position: Position): Tree['wood'] | null {
    return this.#treeAt.get(keyOf(position))?.wood ?? null;
  }

  isRock(position: Position): boolean {
    const key = keyOf(position);
    return this.grid.isBlocked(position) && !this.#minedRocks.has(key);
  }

  // Abre a casa da rocha. A simulação destina a pedra extraída.
  mineRock(position: Position): boolean {
    if (!this.isRock(position)) return false;
    const key = keyOf(position);
    this.#minedRocks.add(key);
    return true;
  }

  // Tira um minério da jazida. Quando ela acaba, a casa fica livre com uma pedra.
  mine(position: Position): MineResult | null {
    const ore = this.#ores.get(keyOf(position));
    if (ore === undefined) {
      return null;
    }
    ore.remaining--;
    if (ore.remaining > 0) {
      return { item: ore.mineral, depleted: false };
    }
    this.#ores.delete(keyOf(position));
    this.placeItem(position, 'stone');
    return { item: ore.mineral, depleted: true };
  }

  // Corta a árvore inteira e devolve a quantidade de madeira extraída.
  chop(position: Position): { logs: number; wood: Tree['wood'] } | null {
    const tree = this.#treeAt.get(keyOf(position));
    if (tree === undefined) return null;
    const result = { logs: tree.cells.length, wood: tree.wood };
    this.#removeTree(tree);
    return result;
  }

  // RN28
  upgradeWarehouse(): void {
    this.#warehouseLevel++;
    this.warehouse.grow(WAREHOUSE_PER_LEVEL);
  }

  // --- o tempo (RN26, RN27)

  // Um tick do mundo. `isOccupied` diz onde há robô: nada cresce em cima dele.
  advance(isOccupied: (position: Position) => boolean): void {
    this.#ticks++;
    if (this.#plots.size > 0) {
      const irrigated = this.#irrigated();
      for (const [key, plot] of this.#plots) {
        if (irrigated.has(key)) plot.moisture = 6;
        if (
          this.#oxygenAreas().cells.has(key) &&
          plot.seed !== null &&
          plot.moisture > 0 &&
          plot.growth < 6
        ) {
          plot.growth++;
          plot.moisture--;
        }
      }
    }
    const { treeGrowEvery, treeMaxCells, branchEvery } = this.settings;
    for (const tree of [...this.#trees]) {
      tree.age++;
      if (tree.lifespan > 0 && tree.age >= tree.lifespan) {
        this.#removeTree(tree);
        for (const cell of tree.cells) this.placeItem(cell, 'branch');
        continue;
      }
      if (
        treeGrowEvery > 0 &&
        tree.age % treeGrowEvery === 0 &&
        tree.cells.length < treeMaxCells
      ) {
        this.#grow(tree, isOccupied);
      }
      if (branchEvery > 0 && tree.age % branchEvery === 0) {
        this.#dropBranch(tree, isOccupied);
      }
    }
    if (
      branchEvery > 0 &&
      this.#ticks % RANDOM_BRANCH_EVERY === 0 &&
      this.#random() < RANDOM_BRANCH_CHANCE
    ) {
      const spot = this.#randomCell();
      if (
        !this.isBlocked(spot) &&
        this.itemAt(spot) === null &&
        !this.isBase(spot) &&
        !isOccupied(spot)
      ) {
        this.placeItem(spot, 'branch');
      }
    }
    const { treeEvery, maxTrees, oreEvery, maxOres } = this.settings;
    if (
      treeEvery > 0 &&
      this.#trees.size < maxTrees &&
      this.#random() < 1 / treeEvery
    ) {
      this.#spawnTree(isOccupied);
    }
    if (
      oreEvery > 0 &&
      this.#ores.size < maxOres &&
      this.#random() < 1 / oreEvery
    ) {
      this.#spawnOre(isOccupied);
    }
  }

  // Para testes e cenários: uma árvore nas casas dadas (respeitando RN11)
  plantTree(
    cells: readonly Position[],
    lifespan = 0,
    wood: Tree['wood'] = 'log',
  ): void {
    if (!this.#canBlock(cells, () => false)) {
      throw new RangeError('Não dá para plantar a árvore nessas casas');
    }
    this.#addTree({ cells: [...cells], age: 0, lifespan, wood });
  }

  addOre(
    position: Position,
    remaining = this.settings.oreUses,
    mineral: Ore['mineral'] = 'iron',
  ): void {
    if (!this.#canBlock([position], () => false)) {
      throw new RangeError('Não dá para pôr a jazida nessa casa');
    }
    this.#ores.set(keyOf(position), { position, remaining, mineral });
  }

  #groundAt(position: Position): Ground {
    const key = keyOf(position);
    if (this.isRock(position)) {
      return 'rock';
    }
    if (this.#treeAt.has(key)) {
      return 'tree';
    }
    if (this.#ores.has(key)) {
      return 'ore';
    }
    if (this.#bridges.has(key)) return 'bridge';
    return this.isBase(position)
      ? 'base'
      : (this.#specialGround.get(key) ?? 'free');
  }

  #populate(): void {
    const { stones, initialTrees, initialOres, treeMaxCells } = this.settings;
    let placed = 0;
    for (let i = 0; i < stones * 20 && placed < stones; i++) {
      const cell = this.#randomCell();
      if (!this.#nearBase(cell) && this.placeItem(cell, 'stone')) {
        placed++;
      }
    }
    for (let i = 0; i < initialTrees; i++) {
      const tree = this.#spawnTree(() => false);
      if (tree === undefined) {
        continue;
      }
      // Árvores de idades e tamanhos variados
      const extra = Math.floor(this.#random() * treeMaxCells);
      for (let g = 0; g < extra && tree.cells.length < treeMaxCells; g++) {
        this.#grow(tree, () => false);
      }
    }
    for (let i = 0; i < initialOres; i++) {
      this.#spawnOre(() => false);
    }
    for (
      let i = 0;
      i < Math.floor((this.max - this.min + 1) ** 2 * 0.025);
      i++
    ) {
      const cell = this.#randomCell();
      if (
        !this.#nearBase(cell) &&
        !this.isBlocked(cell) &&
        !this.#items.has(keyOf(cell)) &&
        !this.isBase(cell)
      ) {
        this.#specialGround.set(keyOf(cell), i % 2 === 0 ? 'sand' : 'ice');
      }
    }
  }

  #spawnTree(isOccupied: (position: Position) => boolean): Tree | undefined {
    for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS; attempt++) {
      const cell = this.#randomCell();
      if (this.#canBlock([cell], isOccupied)) {
        const { treeLifespan } = this.settings;
        const lifespan =
          treeLifespan === 0
            ? 0
            : treeLifespan + Math.floor((this.#random() * treeLifespan) / 2);
        const roll = this.#random();
        const wood =
          roll < 0.6 ? 'log' : roll < 0.9 ? 'hardwood' : 'ancientWood';
        const tree: Tree = { cells: [cell], age: 0, lifespan, wood };
        this.#addTree(tree);
        return tree;
      }
    }
    return undefined;
  }

  // Jazidas nascem encostadas nas rochas
  #spawnOre(isOccupied: (position: Position) => boolean): void {
    const rocks = this.grid.obstacles.flatMap((obstacle) => obstacle.cells);
    for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS; attempt++) {
      const rock = pick(rocks, this.#random);
      const cell = rock && pick(sideNeighbors(rock), this.#random);
      if (cell !== undefined && this.#canBlock([cell], isOccupied)) {
        const roll = this.#random();
        const mineral =
          roll < 0.5
            ? 'copper'
            : roll < 0.82
              ? 'iron'
              : roll < 0.96
                ? 'gold'
                : 'diamond';
        this.#ores.set(keyOf(cell), {
          position: cell,
          remaining: this.settings.oreUses,
          mineral,
        });
        return;
      }
    }
  }

  #addTree(tree: Tree): void {
    this.#trees.add(tree);
    for (const cell of tree.cells) {
      this.#treeAt.set(keyOf(cell), tree);
    }
  }

  // A árvore ganha uma casa vizinha (pelos lados)
  #grow(tree: Tree, isOccupied: (position: Position) => boolean): void {
    const own = new Set(tree.cells.map(keyOf));
    const candidates = shuffle(
      tree.cells.flatMap(sideNeighbors).filter((cell) => !own.has(keyOf(cell))),
      this.#random,
    );
    const next = candidates.find((cell) => this.#canBlock([cell], isOccupied));
    if (next !== undefined) {
      tree.cells.push(next);
      this.#treeAt.set(keyOf(next), tree);
    }
  }

  // RN26: um galho numa casa livre em volta da árvore (inclusive na diagonal)
  #dropBranch(tree: Tree, isOccupied: (position: Position) => boolean): void {
    let nearbyBranches = 0;
    for (const [key, item] of this.#items) {
      if (item !== 'branch') continue;
      const [x = 0, y = 0] = key.split(',').map(Number);
      if (
        tree.cells.some(
          (cell) =>
            Math.abs(cell.x - x) <= BRANCH_RADIUS &&
            Math.abs(cell.y - y) <= BRANCH_RADIUS,
        )
      ) {
        nearbyBranches++;
      }
    }
    if (nearbyBranches >= MAX_BRANCHES_PER_TREE) return;

    const around = tree.cells.flatMap((cell) => {
      const result: Position[] = [];
      for (let dx = -BRANCH_RADIUS; dx <= BRANCH_RADIUS; dx++) {
        for (let dy = -BRANCH_RADIUS; dy <= BRANCH_RADIUS; dy++) {
          result.push(cell.translate(dx, dy));
        }
      }
      return result;
    });
    const free = around.filter(
      (cell) =>
        this.contains(cell) &&
        !this.isBlocked(cell) &&
        !this.#specialGround.has(keyOf(cell)) &&
        !this.#starterPlot(cell) &&
        this.itemAt(cell) === null &&
        !this.isBase(cell) &&
        !isOccupied(cell),
    );
    const spot = pick(free, this.#random);
    if (spot !== undefined) {
      this.placeItem(spot, 'branch');
    }
  }

  #removeTree(tree: Tree): void {
    this.#trees.delete(tree);
    for (const cell of tree.cells) {
      this.#treeAt.delete(keyOf(cell));
    }
  }

  // RN11/RN26: só bloqueia casas livres, sem item, sem robô, longe da base e dos
  // cantos, e sem isolar parte da malha
  #canBlock(
    cells: readonly Position[],
    isOccupied: (position: Position) => boolean,
  ): boolean {
    const cornerKeys = new Set(corners(this.min, this.max).map(keyOf));
    const valid = cells.every(
      (cell) =>
        this.contains(cell) &&
        !this.isBlocked(cell) &&
        this.itemAt(cell) === null &&
        !isOccupied(cell) &&
        !this.#nearBase(cell) &&
        !cornerKeys.has(keyOf(cell)),
    );
    if (!valid) {
      return false;
    }
    const blocked = this.#blockedKeys();
    for (const cell of cells) {
      blocked.add(keyOf(cell));
    }
    return allFreeCellsConnected(this.min, this.max, blocked);
  }

  #blockedKeys(): Set<string> {
    const keys = new Set(
      this.grid.obstacles
        .flatMap((obstacle) => obstacle.cells.map(keyOf))
        .filter((key) => !this.#minedRocks.has(key)),
    );
    for (const key of this.#treeAt.keys()) {
      keys.add(key);
    }
    for (const key of this.#ores.keys()) {
      keys.add(key);
    }
    return keys;
  }

  // A base e o 3x3 em volta ficam sempre livres
  #nearBase(cell: Position): boolean {
    return (
      Math.abs(cell.x - this.base.x) <= 1 && Math.abs(cell.y - this.base.y) <= 1
    );
  }

  #randomCell(): Position {
    const side = this.max - this.min + 1;
    return Position.create(
      this.min + Math.floor(this.#random() * side),
      this.min + Math.floor(this.#random() * side),
    );
  }
}

function toPosition([x, y]: [number, number]): Position {
  return Position.create(x, y);
}

function toPair({ x, y }: Position): [number, number] {
  return [x, y];
}

function pick<T>(items: readonly T[], random: Random): T | undefined {
  return items[Math.floor(random() * items.length)];
}
