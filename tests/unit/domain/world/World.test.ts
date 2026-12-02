import { describe, expect, it } from 'vitest';
import { Grid } from '../../../../src/domain/value-objects/Grid.js';
import { Obstacle } from '../../../../src/domain/value-objects/Obstacle.js';
import { Position } from '../../../../src/domain/value-objects/Position.js';
import {
  STATIC_WORLD_SETTINGS,
  World,
  type WorldSettings,
} from '../../../../src/domain/world/World.js';
import { seededRandom } from '../../../../src/infrastructure/random/seededRandom.js';

const at = (x: number, y: number): Position => Position.create(x, y);
const nobody = (): boolean => false;

// Mundo sem nada nascendo sozinho, com os ajustes pedidos
function world(
  settings: Partial<WorldSettings> = {},
  grid: Grid = Grid.square(5),
): World {
  return World.create(
    grid,
    { ...STATIC_WORLD_SETTINGS, ...settings },
    seededRandom(7),
  );
}

function run(target: World, ticks: number, isOccupied = nobody): void {
  for (let i = 0; i < ticks; i++) {
    target.advance(isOccupied);
  }
}

describe('World — base e chão — RN23', () => {
  it('só declara a colônia pronta após colher, irrigar, pressurizar e armazenar alimento', () => {
    const w = world();
    w.startColony();
    const first = at(3, 0);
    const second = at(3, 3);
    for (const center of [first, second]) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          const wall = center.translate(dx, dy);
          w.takeItem(wall);
          expect(w.build(wall, 'oxygen')).toBe(true);
        }
      }
    }
    const wall = at(2, 0);
    expect(w.build(wall, 'pipe')).toBe(true);
    expect(w.build(at(2, -2), 'pump')).toBe(true);
    expect(w.build(at(2, -1), 'pipe')).toBe(true);
    expect(w.till(first)).toBe(true);
    expect(w.sow(first, 'wheatSeed')).toBe(true);
    for (let index = 0; index < 4; index++) w.warehouse.add('wheat');
    expect(w.colonyProgress).toMatchObject({
      oxygen: 2,
      irrigation: true,
      ready: false,
    });
    run(w, 6);
    expect(w.harvest(first)).toBe('wheatSeed');
    expect(w.colonyProgress?.ready).toBe(false);
    w.warehouse.add('wheat');
    expect(w.colonyProgress?.ready).toBe(true);
  });

  it('converte cilindros legados e tolera campos antigos ausentes na colônia', () => {
    const original = world();
    original.startColony();
    const snapshot = original.snapshot();
    if (snapshot.colony === undefined)
      throw new Error('esperava uma colônia ativa');
    delete snapshot.colony.wallPipes;
    delete snapshot.colony.bridges;
    Object.assign(snapshot.warehouse, { oxygenKit: 9, obsolete: 20 });
    const restored = World.restore(snapshot, seededRandom(7));
    expect(restored.warehouse.count('oxygenCylinder')).toBe(2);
    expect(restored.warehouse.list()).toEqual([
      'wheatSeed',
      'wheatSeed',
      'wheatSeed',
      'wheatSeed',
      'oxygenCylinder',
      'oxygenCylinder',
    ]);
    expect(restored.colonyProgress).toMatchObject({
      tutorial: 0,
      bridge: false,
    });
  });

  it('valida estruturas junto ao rio e aceita um tubo por segmento de parede', () => {
    const w = world();
    w.startColony();
    expect(w.research('wheat')).toBe(false);
    expect(w.build(at(4, 4), 'bridge')).toBe(false);
    expect(w.build(at(4, 4), 'pump')).toBe(false);
    expect(w.build(at(4, 4), 'oxygen')).toBe(true);
    expect(w.build(at(4, 4), 'pipe')).toBe(true);
    expect(w.build(at(4, 4), 'pipe')).toBe(false);
    expect(w.describe(at(4, 4)).ground).toBe('oxygen');
    expect(w.harvest(at(4, 4))).toBeNull();
  });

  it('preserva o mundo ao repetir a inicialização e recusa uma malha pequena', () => {
    const small = world({}, Grid.square(2));
    small.startColony();
    expect(small.colonyProgress).toBeNull();
    const w = world();
    w.startColony();
    w.tutorialStep(0);
    const snapshot = w.snapshot();
    w.startColony();
    expect(w.snapshot()).toEqual(snapshot);
  });

  it('restaura saves antigos sem dados opcionais do mundo ou tipos de recurso', () => {
    const original = world();
    original.plantTree([at(3, 3)]);
    original.addOre(at(4, 2));
    const snapshot = original.snapshot();
    delete snapshot.ticks;
    delete snapshot.minedRocks;
    delete snapshot.specialGround;
    for (const tree of snapshot.trees) delete tree.wood;
    for (const ore of snapshot.ores) delete ore.mineral;
    const restored = World.restore(snapshot, seededRandom(7));
    expect(restored.snapshot().ticks).toBe(0);
    expect(restored.treeWood(at(3, 3))).toBe('log');
    expect(restored.oreMineral(at(4, 2))).toBe('iron');
    expect(restored.oreMineral(at(3, 3))).toBeNull();
  });

  it('restaura o custo de solo especial e uma ponte de um save antigo', () => {
    const snapshot = world().snapshot();
    snapshot.specialGround = [
      { x: 2, y: 1, ground: 'sand' },
      { x: 2, y: 2, ground: 'ice' },
      { x: 2, y: 3, ground: 'bridge' },
    ];
    const restored = World.restore(snapshot, seededRandom(7));
    expect(restored.movementCost(at(2, 1))).toBe(2);
    expect(restored.movementCost(at(2, 2))).toBe(0);
    expect(restored.describe(at(2, 3)).ground).toBe('bridge');
    expect(restored.breakBridge(at(2, 3))).toBe(true);
    expect(restored.isBlocked(at(2, 3))).toBe(true);
  });

  it('a base fica na origem, é livre e aparece como base', () => {
    const w = World.of(Grid.square(3, [Obstacle.create([at(2, 2)])]));

    expect(w.base).toEqual(at(0, 0));
    expect(w.isBase(at(0, 0))).toBe(true);
    expect(w.isBlocked(at(0, 0))).toBe(false);
    expect(w.describe(at(0, 0))).toEqual({ ground: 'base', item: null });
    expect(w.describe(at(2, 2))).toEqual({ ground: 'rock', item: null });
    expect(w.describe(at(1, 2))).toEqual({ ground: 'free', item: null });
    expect(w.warehouse.capacity).toBe(10);
  });

  it('o armazém cresce 10 a cada nível — RN28', () => {
    const w = World.of(Grid.square(3));
    w.upgradeWarehouse();

    expect(w.warehouseLevel).toBe(1);
    expect(w.warehouse.capacity).toBe(20);
  });
});

describe('World — itens — RN25', () => {
  it('espalha itens soltos na ordem de distância e deixa a operação inteira intacta se faltar lugar', () => {
    const w = world({}, Grid.square(2));
    const center = at(0, 0);
    w.placeItem(at(0, -1), 'stone');
    w.dropItem(at(1, 0), 'log');
    expect(w.placeItemsNearby(center, ['log'])).toBe(true);
    expect(
      w.placeItemsNearby(center, ['branch', 'stone'], (position) =>
        position.equals(at(-1, 0)),
      ),
    ).toBe(true);
    expect(w.itemAt(at(0, 1))).toBe('branch');
    expect(w.itemAt(at(0, -2))).toBe('stone');
    expect(
      w.placeItemsNearby(
        center,
        ['branch', 'stone'],
        (position) => !position.equals(at(-1, 0)),
      ),
    ).toBe(false);
    expect(w.itemAt(at(-1, 0))).toBeNull();
    expect(w.itemCount).toBe(4);
  });

  it('preserva a ordem da pilha ao restaurar e valida o índice antes de remover', () => {
    const original = world();
    const cell = at(2, 3);
    original.placeItem(cell, 'branch');
    original.dropItem(cell, 'hardwood');
    original.dropItem(cell, 'stone');
    const w = World.restore(original.snapshot(), seededRandom(7));
    expect(w.itemsAt(cell)).toEqual(['branch', 'hardwood', 'stone']);
    expect(w.takeItem(cell, 0.5)).toBeNull();
    expect(w.takeItem(cell, 5)).toBeNull();
    expect(w.takeItem(cell, 'iron')).toBeNull();
    expect(w.takeItem(cell, 'hardwood')).toBe('hardwood');
    expect(w.takeItem(cell, 0)).toBe('branch');
    expect(w.takeItem(cell, 0)).toBe('stone');
    expect(w.takeItem(cell)).toBeNull();
  });

  it('põe e tira itens só em casa livre e vazia', () => {
    const w = world();
    w.plantTree([at(3, 3)]);

    expect(w.placeItem(at(2, 2), 'stone')).toBe(true);
    expect(w.placeItem(at(2, 2), 'branch')).toBe(false);
    expect(w.placeItem(at(3, 3), 'branch')).toBe(false);
    expect(w.placeItem(at(9, 9), 'branch')).toBe(false);
    expect(w.describe(at(2, 2))).toEqual({ ground: 'free', item: 'stone' });
    expect(w.takeItem(at(2, 2))).toBe('stone');
    expect(w.takeItem(at(2, 2))).toBeNull();
    expect(w.itemCount).toBe(0);
  });
});

describe('World — árvores — RN26', () => {
  it('a árvore bloqueia a casa e cresce 1 casa a cada N ticks, até o máximo', () => {
    const w = world({ treeGrowEvery: 2, treeMaxCells: 3 });
    w.plantTree([at(3, 3)]);

    expect(w.isBlocked(at(3, 3))).toBe(true);
    expect(w.describe(at(3, 3)).ground).toBe('tree');
    run(w, 2);
    expect(blockedAround(w, at(3, 3))).toBe(2);
    run(w, 2);
    expect(blockedAround(w, at(3, 3))).toBe(3);
    run(w, 10);
    expect(blockedAround(w, at(3, 3))).toBe(3);
  });

  it('não cresce em cima de robô', () => {
    const w = world({ treeGrowEvery: 1, treeMaxCells: 5 });
    w.plantTree([at(3, 3)]);

    run(w, 5, () => true);

    expect(blockedAround(w, at(3, 3))).toBe(1);
  });

  it('árvore com 3 casas ou mais solta galhos em volta', () => {
    const w = world({ branchEvery: 1 });
    w.plantTree([at(3, 3), at(3, 4), at(4, 3)]);

    run(w, 3);

    expect(w.itemCount).toBe(2);
    for (let x = -5; x <= 5; x++) {
      for (let y = -5; y <= 5; y++) {
        const item = w.itemAt(at(x, y));
        if (item !== null) {
          expect(item).toBe('branch');
          expect(Math.abs(x - 3) <= 2 && Math.abs(y - 3) <= 2).toBe(true);
        }
      }
    }
  });

  it('a árvore que cai pelo tempo deixa gravetos', () => {
    const w = world();
    w.plantTree([at(3, 3), at(3, 4)], 2);

    run(w, 1);
    expect(w.treeCount).toBe(1);
    run(w, 1);

    expect(w.treeCount).toBe(0);
    expect(w.isBlocked(at(3, 3))).toBe(false);
    expect(w.describe(at(3, 3))).toEqual({ ground: 'free', item: 'branch' });
    expect(w.itemAt(at(3, 4))).toBe('branch');
  });

  it('nascem árvores novas, até o máximo', () => {
    const w = world({ treeEvery: 1, maxTrees: 2, treeLifespan: 50 });

    run(w, 10);

    expect(w.treeCount).toBe(2);
  });

  it('não planta perto da base, nos cantos nem isolando parte da malha — RN11', () => {
    const w = world();

    expect(() => {
      w.plantTree([at(1, 1)]);
    }).toThrow(RangeError);
    expect(() => {
      w.plantTree([at(5, 5)]);
    }).toThrow(RangeError);
    // fechar a casa (5,4) entre o canto e as árvores isolaria o canto (5,5)
    w.plantTree([at(4, 5)]);
    expect(() => {
      w.plantTree([at(5, 4)]);
    }).toThrow(RangeError);
  });
});

describe('World — jazidas — RN27', () => {
  it('nascem encostadas nas rochas', () => {
    const w = world(
      { oreEvery: 1, maxOres: 1 },
      Grid.square(5, [Obstacle.create([at(3, 3)])]),
    );

    run(w, 3);

    expect(w.oreCount).toBe(1);
    const ores = [at(3, 4), at(3, 2), at(4, 3), at(2, 3)].filter((cell) =>
      w.isOre(cell),
    );
    expect(ores).toHaveLength(1);
  });

  it('cada mineração tira 1 ferro; quando acaba, vira casa livre com uma pedra', () => {
    const w = world();
    w.addOre(at(3, 3), 2);

    expect(w.mine(at(3, 3))).toEqual({ item: 'iron', depleted: false });
    expect(w.mine(at(3, 3))).toEqual({ item: 'iron', depleted: true });
    expect(w.isOre(at(3, 3))).toBe(false);
    expect(w.describe(at(3, 3))).toEqual({ ground: 'free', item: 'stone' });
    expect(w.mine(at(3, 3))).toBeNull();
  });

  it('não põe jazida perto da base', () => {
    expect(() => {
      world().addOre(at(0, 1));
    }).toThrow(RangeError);
  });
});

describe('World — criação e snapshot', () => {
  it('espalha pedras, árvores e jazidas; a base e o 3x3 em volta ficam livres', () => {
    const grid = Grid.square(10, [Obstacle.create([at(5, 5), at(5, 6)])]);
    const w = World.create(
      grid,
      {
        ...STATIC_WORLD_SETTINGS,
        stones: 8,
        initialTrees: 3,
        initialOres: 2,
        treeMaxCells: 4,
        treeLifespan: 100,
      },
      seededRandom(3),
    );

    expect(w.itemCount).toBe(8);
    expect(w.treeCount).toBe(3);
    expect(w.oreCount).toBe(2);
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        expect(w.isBlocked(at(x, y))).toBe(false);
        expect(w.itemAt(at(x, y))).toBeNull();
      }
    }
  });

  it('o snapshot volta ao mesmo mundo — RN30', () => {
    const w = world({ stones: 4, initialTrees: 2, treeLifespan: 30 });
    w.addOre(at(-4, -4), 2);
    w.warehouse.add('log');
    w.upgradeWarehouse();

    const restored = World.restore(
      JSON.parse(JSON.stringify(w.snapshot())) as ReturnType<World['snapshot']>,
      seededRandom(1),
    );

    expect(restored.snapshot()).toEqual(w.snapshot());
    expect(restored.warehouse.capacity).toBe(20);
  });
});

// Quantas casas bloqueadas há no 5x5 em volta
function blockedAround(w: World, center: Position): number {
  let count = 0;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      if (w.isBlocked(center.translate(dx, dy))) {
        count++;
      }
    }
  }
  return count;
}
describe('Colônia — contorno, irrigação e salvamento', () => {
  it('fecha um contorno completo, conduz água pela parede e preserva a colheita ao carregar', () => {
    const world = World.of(Grid.square(5));
    world.startColony();
    const plot = at(-2, 0);
    for (const [x, y] of [
      [-3, -1],
      [-3, 0],
      [-3, 1],
      [-2, -1],
      [-2, 1],
      [-1, -1],
      [-1, 0],
    ] as const) {
      expect(world.build(at(x, y), 'oxygen')).toBe(true);
    }
    expect(world.hasOxygen(plot)).toBe(false);
    expect(world.till(plot)).toBe(false);
    expect(world.build(at(-1, 1), 'oxygen')).toBe(true);
    expect(world.hasOxygen(plot)).toBe(true);
    expect(world.hasOxygen(at(-1, 0))).toBe(false);
    expect(world.hasOxygen(at(-4, 0))).toBe(false);
    expect(world.till(plot)).toBe(true);
    expect(world.sow(plot, 'wheatSeed')).toBe(true);
    world.advance(() => false);
    expect(world.plotAt(plot)?.growth).toBe(0);
    const pump = at(0, 1);
    world.takeItem(pump);
    expect(world.build(pump, 'pump')).toBe(true);
    expect(world.build(at(-1, 1), 'pipe')).toBe(true);
    expect(world.build(at(-2, 1), 'pipe')).toBe(true);
    expect(world.colonyProgress?.irrigation).toBe(true);
    expect(world.isBlocked(at(1, 0))).toBe(true);
    expect(world.build(at(1, 0), 'bridge')).toBe(true);
    expect(world.isBlocked(at(1, 0))).toBe(false);
    const restored = World.restore(world.snapshot(), () => 0.5);
    expect(restored.describe(at(1, 0)).ground).toBe('bridge');
    expect(restored.breakBridge(at(1, 0))).toBe(true);
    expect(restored.describe(at(1, 0)).ground).toBe('river');
    expect(restored.isBlocked(at(1, 0))).toBe(true);
    expect(restored.build(at(1, 0), 'bridge')).toBe(true);
    for (let i = 0; i < 6; i++) restored.advance(() => false);
    expect(restored.harvest(plot)).toBe('wheatSeed');
    expect(restored.colonyProgress).toMatchObject({
      oxygen: 1,
      irrigation: true,
      bridge: true,
    });
  });
});
