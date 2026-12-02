import type { ItemCounts, ItemKind } from './Item.js';
import { UPGRADES } from './Upgrade.js';

export interface Recipe {
  product: ItemKind | 'axe' | 'pickaxe' | 'bridge';
  ingredients: Partial<ItemCounts>;
  quantity?: number;
  station?: 'riverbank' | 'base';
  research?: ItemKind;
}

export const BRIDGE_COST = { log: 8, stone: 8 } as const;

export const RECIPES: readonly Recipe[] = [
  { product: 'pickaxe', ingredients: UPGRADES.pickaxe.cost },
  { product: 'axe', ingredients: UPGRADES.axe.cost },
  { product: 'hoe', ingredients: { branch: 1, stone: 1 } },
  { product: 'workbench', ingredients: { log: 2, stone: 2 }, station: 'base' },
  { product: 'oxygenCylinder', ingredients: { log: 2, stone: 2 } },
  { product: 'largeOxygenCylinder', ingredients: { log: 4, stone: 4 } },
  { product: 'extraLargeOxygenCylinder', ingredients: { log: 8, stone: 8 } },
  { product: 'bridge', ingredients: BRIDGE_COST, station: 'riverbank' },
  { product: 'pump', ingredients: { copper: 2, stone: 2 }, research: 'wheat' },
  { product: 'pipe', ingredients: { log: 1 }, research: 'wheat' },
];

export const COLONY_ACTIONS = [
  'captureWater',
  'buildOxygen',
  'till',
  'water',
  'harvest',
  'buildBridge',
  'breakBridge',
  'buildPump',
  'layPipe',
  'buildWorkbench',
] as const;

export type ColonyAction = (typeof COLONY_ACTIONS)[number];
export type Seed = 'wheatSeed' | 'beanSeed';

export interface FarmPlot {
  seed: Seed | null;
  moisture: number;
  growth: number;
}

export interface ColonySnapshot {
  tutorial: number;
  researched: ItemKind[];
  plots: [string, FarmPlot][];
  wallPipes?: string[];
  bridges?: string[];
  firstHarvest: boolean;
}
