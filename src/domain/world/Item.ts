// RN25: itens que ficam no chão e ocupam espaço no armazenamento
export const ITEM_KINDS = [
  'branch',
  'stone',
  'log',
  'hardwood',
  'ancientWood',
  'copper',
  'iron',
  'gold',
  'diamond',
  'wheatSeed',
  'wheat',
  'beanSeed',
  'bean',
  'water',
  'hoe',
  'oxygenCylinder',
  'largeOxygenCylinder',
  'extraLargeOxygenCylinder',
  'pump',
  'pipe',
  'workbench',
] as const;

export type ItemKind = (typeof ITEM_KINDS)[number];

export const OXYGEN_CYLINDERS = [
  { item: 'oxygenCylinder', units: 15 },
  { item: 'largeOxygenCylinder', units: 30 },
  { item: 'extraLargeOxygenCylinder', units: 60 },
] as const;
export type OxygenCylinder = (typeof OXYGEN_CYLINDERS)[number]['item'];
export type HeldItem = ItemKind | 'axe' | 'pickaxe';
export const QUICK_SLOT_COUNT = 5;

export const ITEM_LABELS: Readonly<Record<ItemKind, string>> = {
  branch: 'Galhos',
  stone: 'Pedras',
  log: 'Troncos',
  hardwood: 'Madeira nobre',
  ancientWood: 'Madeira ancestral',
  copper: 'Cobre',
  iron: 'Ferro',
  gold: 'Ouro',
  diamond: 'Diamantes',
  wheatSeed: 'Sementes de trigo',
  wheat: 'Trigo',
  beanSeed: 'Sementes de feijão',
  bean: 'Feijão',
  water: 'Água',
  hoe: 'Enxada',
  oxygenCylinder: 'Cilindro pequeno (15 un.)',
  largeOxygenCylinder: 'Cilindro grande (30 un.)',
  extraLargeOxygenCylinder: 'Cilindro extragrande (60 un.)',
  pump: 'Bomba',
  pipe: 'Tubos',
  workbench: 'Estação de trabalho',
};

export function itemFromQuery(value: string): ItemKind | undefined {
  if (isItemKind(value)) return value;
  const query = value
    .trim()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
  const aliases: Readonly<Partial<Record<string, ItemKind>>> = {
    galho: 'branch',
    graveto: 'branch',
    gravetos: 'branch',
    pedra: 'stone',
    madeira: 'log',
    madeiras: 'log',
    tronco: 'log',
    ferros: 'iron',
    diamante: 'diamond',
    tubo: 'pipe',
    'semente de trigo': 'wheatSeed',
    'semente de feijao': 'beanSeed',
    'cilindro pequeno': 'oxygenCylinder',
    'cilindro grande': 'largeOxygenCylinder',
    'cilindro extragrande': 'extraLargeOxygenCylinder',
  };
  return (
    ITEM_KINDS.find(
      (kind) =>
        ITEM_LABELS[kind]
          .normalize('NFD')
          .replace(/\p{M}/gu, '')
          .toLowerCase() === query,
    ) ?? (Object.hasOwn(aliases, query) ? aliases[query] : undefined)
  );
}

export function isLooseItem(item: ItemKind): boolean {
  return (
    item === 'branch' ||
    item === 'stone' ||
    item === 'wheatSeed' ||
    item === 'beanSeed'
  );
}

// Quantidade máxima de um mesmo material em um espaço.
export const ITEM_STACK_LIMITS: Readonly<Record<ItemKind, number>> = {
  branch: 8,
  stone: 8,
  log: 4,
  hardwood: 4,
  ancientWood: 4,
  copper: 4,
  iron: 4,
  gold: 4,
  diamond: 4,
  wheatSeed: 8,
  wheat: 8,
  beanSeed: 8,
  bean: 8,
  water: 4,
  hoe: 1,
  oxygenCylinder: 1,
  largeOxygenCylinder: 1,
  extraLargeOxygenCylinder: 1,
  pump: 1,
  pipe: 8,
  workbench: 1,
};

export type ItemCounts = Record<ItemKind, number>;

export function isItemKind(value: string): value is ItemKind {
  return (ITEM_KINDS as readonly string[]).includes(value);
}

export function itemFromSave(value: string): ItemKind | undefined {
  if (value === 'oxygenKit') return 'oxygenCylinder';
  return isItemKind(value) ? value : undefined;
}

export function noItems(): ItemCounts {
  return {
    branch: 0,
    stone: 0,
    log: 0,
    hardwood: 0,
    ancientWood: 0,
    copper: 0,
    iron: 0,
    gold: 0,
    diamond: 0,
    wheatSeed: 0,
    wheat: 0,
    beanSeed: 0,
    bean: 0,
    water: 0,
    hoe: 0,
    oxygenCylinder: 0,
    largeOxygenCylinder: 0,
    extraLargeOxygenCylinder: 0,
    pump: 0,
    pipe: 0,
    workbench: 0,
  };
}
