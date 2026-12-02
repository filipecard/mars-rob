import { describe, expect, it } from 'vitest';
import { Fleet } from '../../../../src/domain/entities/Fleet.js';
import {
  DEFAULT_ROBOT_SETTINGS,
  type RobotSettings,
} from '../../../../src/domain/entities/Robot.js';
import {
  Simulation,
  type SimulationEvent,
} from '../../../../src/domain/simulation/Simulation.js';
import { Grid } from '../../../../src/domain/value-objects/Grid.js';
import { Obstacle } from '../../../../src/domain/value-objects/Obstacle.js';
import { Position } from '../../../../src/domain/value-objects/Position.js';
import {
  STATIC_WORLD_SETTINGS,
  World,
} from '../../../../src/domain/world/World.js';

const at = (x: number, y: number): Position => Position.create(x, y);

function setup(
  options: {
    battery?: number;
    cargo?: number;
    warehouse?: number;
    solarEvery?: number;
    position?: Position;
    grid?: Grid;
  } = {},
) {
  const world = World.create(
    options.grid ?? Grid.square(4),
    { ...STATIC_WORLD_SETTINGS, warehouse: options.warehouse ?? 50 },
    () => 0.5,
  );
  const settings: RobotSettings = {
    ...DEFAULT_ROBOT_SETTINGS,
    battery: options.battery ?? 20,
    cargo: options.cargo ?? 10,
    solarEvery: options.solarEvery ?? 5,
  };
  const fleet = Fleet.place(
    world,
    [{ position: options.position ?? at(0, 0) }],
    settings,
  );
  return { world, simulation: new Simulation(fleet) };
}

function run(simulation: Simulation, source: string): SimulationEvent[] {
  simulation.loadScript(1, source);
  const events: SimulationEvent[] = [];
  for (let i = 0; i < 50 && !simulation.idle; i++)
    events.push(...simulation.advance());
  return events;
}

describe('Simulation — bateria, coleta, mineração e melhorias', () => {
  it('avança as primeiras missões com exploração, estoque, ferramentas e água', () => {
    const { world, simulation } = setup({ battery: 80 });
    world.startColony();
    for (let index = 0; index < 7; index++) world.warehouse.add('branch');
    for (let index = 0; index < 4; index++) world.warehouse.add('stone');
    run(
      simulation,
      `print('olá'); forward(); backward(); craft('axe'); craft('pickaxe')`,
    );
    expect(world.colonyProgress?.tutorial).toBe(4);

    run(simulation, 'forward(); captureWater(); backward()');
    expect(world.colonyProgress?.tutorial).toBe(5);
    expect(simulation.fleet.robot(1).cargo.count('water')).toBe(1);
  });

  it('conserva carga e estoque quando não há casa livre para descarte', () => {
    const { world, simulation } = setup({ grid: Grid.square(1) });
    const robot = simulation.fleet.robot(1);
    robot.cargo.add('stone');
    world.warehouse.add('stone');
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        if (x !== 0 || y !== 0)
          expect(world.placeItem(at(x, y), 'branch')).toBe(true);
      }
    }
    const failed = run(
      simulation,
      "discard('stone'); discardAll(); discardWarehouse('stone'); withdraw('branch')",
    ).filter((event) => event.kind === 'failed');
    expect(failed.map(({ action, reason }) => [action, reason])).toEqual([
      ['discard', 'full'],
      ['discardAll', 'full'],
      ['discardWarehouse', 'full'],
      ['withdraw', 'nothing'],
    ]);
    expect(world.itemCount).toBe(8);
    expect(robot.cargo.list()).toEqual(['stone']);
    expect(world.warehouse.list()).toEqual(['stone']);
  });

  it.each([
    ['iron', 2],
    ['gold', 3],
    ['diamond', 4],
  ] as const)('exige para %s uma picareta de nível %i', (mineral, level) => {
    const { world, simulation } = setup({ position: at(2, 1) });
    const robot = simulation.fleet.robot(1);
    const deposit = at(2, 2);
    world.addOre(deposit, 2, mineral);
    for (let index = 1; index < level; index++) robot.applyUpgrade('pickaxe');
    expect(run(simulation, "hold('pickaxe'); mine()")).toContainEqual(
      expect.objectContaining({
        kind: 'failed',
        action: 'mine',
        reason: 'noTool',
      }),
    );
    expect(robot.cargo.count(mineral)).toBe(0);
    robot.applyUpgrade('pickaxe');
    expect(run(simulation, 'mine()')).toContainEqual(
      expect.objectContaining({
        kind: 'mined',
        item: mineral,
        depleted: false,
      }),
    );
    expect(robot.cargo.count(mineral)).toBe(1);
  });

  it.each([true, false])(
    'quebra a rocha com carga cheia = %s e conserva a pedra',
    (full) => {
      const rock = at(2, 2);
      const position = at(2, 1);
      const grid = Grid.square(4, [Obstacle.create([rock])]);
      const { world, simulation } = setup({ grid, position, cargo: 1 });
      const robot = simulation.fleet.robot(1);
      robot.applyUpgrade('pickaxe');
      if (full) robot.cargo.add('log');
      const events = run(simulation, "hold('pickaxe'); mine()");
      const mined = events.find((event) => event.kind === 'rockMined');
      expect(mined?.dropped).toBe(full ? true : undefined);
      expect(world.isBlocked(rock)).toBe(false);
      expect(robot.cargo.count('stone')).toBe(full ? 0 : 1);
      expect(world.itemsAt(position)).toEqual(full ? ['stone'] : []);
    },
  );

  it('recusa captura de água quando a carga não comporta mais uma pilha', () => {
    const { world, simulation } = setup({ position: at(2, 1), cargo: 1 });
    world.startColony();
    const robot = simulation.fleet.robot(1);
    robot.cargo.add('log');
    expect(run(simulation, 'captureWater()')).toContainEqual(
      expect.objectContaining({
        kind: 'failed',
        action: 'captureWater',
        reason: 'full',
      }),
    );
    expect(robot.cargo.list()).toEqual(['log']);
  });

  it('salva e reinicia o script ativo e descarta scripts antigos com erro de sintaxe', () => {
    const { simulation } = setup();
    simulation.loadScript(1, "print('início'); forward(); wait()");
    simulation.advance();
    const snapshot = simulation.snapshot();
    expect(snapshot.scripts).toEqual([
      { robot: 1, source: "print('início'); forward(); wait()" },
    ]);
    const restored = Simulation.restore(snapshot, () => 0.5);
    expect(restored.tick).toBe(1);
    expect(restored.advance()).toContainEqual(
      expect.objectContaining({ kind: 'printed', text: 'início' }),
    );
    const old = Simulation.restore(
      { ...snapshot, scripts: [{ robot: 1, source: 'let =' }] },
      () => 0.5,
    );
    expect(old.idle).toBe(true);
    expect(() =>
      Simulation.restore(
        { ...snapshot, scripts: [{ robot: 9, source: 'wait()' }] },
        () => 0.5,
      ),
    ).toThrow();
  });

  it('valida fabricação e pesquisa e conserva insumos quando o produto não cabe', () => {
    const { world, simulation } = setup({ cargo: 1, battery: 80 });
    const robot = simulation.fleet.robot(1);
    world.warehouse.add('wheat');
    world.warehouse.add('branch');
    world.warehouse.add('stone');
    robot.cargo.add('log');
    expect(
      run(
        simulation,
        `
        craft('pump'); research('stone'); research('wheat'); research('wheat');
        craft('pickaxe'); craft('hoe'); forward();
        craft('workbench'); craft('hoe'); research('wheat');
      `,
      )
        .filter((event) => event.kind === 'failed')
        .map(({ action, reason }) => [action, reason]),
    ).toEqual([
      ['craft', 'missing'],
      ['research', 'missing'],
      ['research', 'missing'],
      ['craft', 'missing'],
      ['craft', 'full'],
      ['craft', 'notAtBase'],
      ['craft', 'notAtBase'],
      ['research', 'notAtBase'],
    ]);
    expect(world.warehouse.count('wheat')).toBe(0);
    expect(world.warehouse.has({ branch: 1, stone: 1 })).toBe(true);
    expect(robot.cargo.list()).toEqual(['log']);
  });

  it('fabrica a picareta uma vez e relata quando ela precisa estar na mão', () => {
    const { world, simulation } = setup();
    for (let index = 0; index < 7; index++) world.warehouse.add('branch');
    for (let index = 0; index < 4; index++) world.warehouse.add('stone');
    expect(
      run(
        simulation,
        `craft('pickaxe'); craft('axe'); craft('pickaxe'); mine(); chop(); hold('pickaxe'); mine()`,
      )
        .filter((event) => event.kind === 'failed')
        .map(({ action, reason }) => [action, reason]),
    ).toEqual([
      ['craft', 'maxLevel'],
      ['mine', 'wrongItem'],
      ['chop', 'wrongItem'],
      ['mine', 'nothing'],
    ]);
    expect(world.warehouse.isEmpty).toBe(true);
  });

  it('valida o preparo do canteiro e colhe todo o alimento quando há espaço', () => {
    const { world, simulation } = setup({
      position: at(2, 2),
      cargo: 4,
      battery: 100,
    });
    const robot = simulation.fleet.robot(1);
    const failures = (source: string) =>
      run(simulation, source)
        .filter((event) => event.kind === 'failed')
        .map(({ action, reason }) => [action, reason]);
    expect(failures('till(); plant("beanSeed"); water(); harvest()')).toEqual([
      ['till', 'noTool'],
      ['plant', 'missing'],
      ['water', 'missing'],
      ['harvest', 'nothing'],
    ]);
    robot.cargo.add('hoe');
    robot.cargo.add('beanSeed');
    robot.cargo.add('water');
    expect(
      failures(`
      till(); plant('beanSeed'); water();
      hold('hoe'); till(); hold('beanSeed'); plant('beanSeed'); hold('water'); water();
    `),
    ).toEqual([
      ['till', 'wrongItem'],
      ['plant', 'wrongItem'],
      ['water', 'wrongItem'],
      ['till', 'nothing'],
      ['plant', 'nothing'],
      ['water', 'nothing'],
    ]);
    for (let x = 1; x <= 3; x++) {
      for (let y = 1; y <= 3; y++) {
        if (x !== 2 || y !== 2)
          expect(world.build(at(x, y), 'oxygen')).toBe(true);
      }
    }
    expect(
      failures(`
      hold('hoe'); till(); till();
      hold('beanSeed'); plant('beanSeed'); harvest();
      hold('water'); water();
    `),
    ).toEqual([
      ['till', 'nothing'],
      ['harvest', 'nothing'],
    ]);
    robot.cargo.add('log');
    robot.cargo.add('stone');
    run(simulation, 'wait();'.repeat(6));
    expect(failures('harvest()')).toEqual([['harvest', 'full']]);
    expect(world.plotAt(robot.position)?.seed).toBe('beanSeed');
    expect(failures('discard(1); harvest()')).toEqual([]);
    expect(robot.cargo.has({ bean: 1, beanSeed: 1, hoe: 1 })).toBe(true);
    expect(world.plotAt(robot.position)?.seed).toBeNull();
  });

  it('instala irrigação perto do rio e recusa construções sem material ou na casa errada', () => {
    const { world, simulation } = setup({ position: at(2, 1), battery: 100 });
    const robot = simulation.fleet.robot(1);
    const failures = (source: string) =>
      run(simulation, source)
        .filter((event) => event.kind === 'failed')
        .map(({ action, reason }) => [action, reason]);
    expect(
      failures(
        'captureWater(); buildBridge(); buildPump(); layPipe(); breakBridge()',
      ),
    ).toEqual([
      ['captureWater', 'nothing'],
      ['buildBridge', 'wrongItem'],
      ['buildPump', 'missing'],
      ['layPipe', 'missing'],
      ['breakBridge', 'nothing'],
    ]);
    world.startColony();
    robot.cargo.add('log');
    robot.cargo.add('pump');
    robot.cargo.add('pipe');
    expect(
      failures(`
      hold('log'); buildBridge(); buildPump();
      hold('pump'); buildPump(); captureWater(); hold('pipe'); layPipe();
    `),
    ).toEqual([
      ['buildBridge', 'missing'],
      ['buildPump', 'wrongItem'],
      ['layPipe', 'nothing'],
    ]);
    expect(world.describe(at(2, 2)).ground).toBe('pump');
    expect(robot.cargo.has({ water: 1, pipe: 1 })).toBe(true);
  });

  it('descarta unidades por tipo e recusa retirada e descarte fora da base', () => {
    const { world, simulation } = setup({ cargo: 1, battery: 80 });
    const robot = simulation.fleet.robot(1);
    robot.cargo.add('log');
    world.warehouse.add('branch');
    world.warehouse.add('stone');
    world.warehouse.add('stone');
    expect(
      run(
        simulation,
        `
      withdraw('stone'); discard('stone'); discard('log'); discardAll();
      discardWarehouse('branch'); discardWarehouse('branch'); discardWarehouse(20);
      withdraw('stone'); discardAll(); forward(); withdraw(0); discardWarehouse(0);
    `,
      )
        .filter((event) => event.kind === 'failed')
        .map(({ action, reason }) => [action, reason]),
    ).toEqual([
      ['withdraw', 'full'],
      ['discard', 'nothing'],
      ['discardAll', 'empty'],
      ['discardWarehouse', 'nothing'],
      ['discardWarehouse', 'nothing'],
      ['withdraw', 'notAtBase'],
      ['discardWarehouse', 'notAtBase'],
    ]);
    expect(world.warehouse.list()).toEqual(['stone']);
    expect(robot.cargo.isEmpty).toBe(true);
    expect(world.itemCount).toBe(2);
  });

  it('consulta receitas e fabrica os segmentos de uma área de cultivo', () => {
    const { world, simulation } = setup();
    world.warehouse.add('log');
    world.warehouse.add('log');
    world.warehouse.add('stone');
    world.warehouse.add('stone');
    const events = run(
      simulation,
      `print(recipe('madeira')); craft('oxygenCylinder'); hold('oxygenCylinder'); forward(); oxygenate()`,
    );
    expect(
      events.some(
        (event) =>
          event.kind === 'printed' && event.text.includes('oxygenCylinder'),
      ),
    ).toBe(true);
    expect(events.some((event) => event.kind === 'failed')).toBe(false);
    expect(world.describe(at(0, 1)).ground).toBe('oxygen');
    expect(world.hasOxygen(at(0, 2))).toBe(false);
    expect(simulation.fleet.robot(1).cargo.count('oxygenCylinder')).toBe(0);
    expect(simulation.fleet.robot(1).oxygen).toBe(14);
    const restored = Simulation.restore(
      simulation.snapshot(),
      () => 0.5,
    ).fleet.robot(1);
    expect(restored.oxygen).toBe(14);
    expect(restored.heldItem).toBe('oxygenCylinder');
  });

  it('consulta receitas pelo nome exibido no inventário', () => {
    const { simulation } = setup();
    const printed = run(
      simulation,
      `print(recipe('Galhos')); print(recipe('Pedras'))`,
    )
      .filter((event) => event.kind === 'printed')
      .map((event) => event.text);
    expect(printed.some((line) => line.includes('product: axe'))).toBe(true);
    expect(printed.some((line) => line.includes('product: bridge'))).toBe(true);
  });

  it('respeita o item na mão, a capacidade dos cilindros e a casa sob o robô', () => {
    const { world, simulation } = setup();
    const robot = simulation.fleet.robot(1);
    robot.applyUpgrade('axe');
    robot.cargo.add('largeOxygenCylinder');
    world.placeItem(at(0, 1), 'stone');
    const events = run(
      simulation,
      `
      hold('axe'); forward(); print(oxygenate());
      hold('largeOxygenCylinder'); print(oxygenate());
      collect(); print(oxygenate()); print(heldItem());
    `,
    );
    expect(
      events
        .filter((event) => event.kind === 'printed')
        .map((event) => event.text),
    ).toEqual(['false', 'false', 'true', 'largeOxygenCylinder']);
    expect(world.describe(at(0, 1)).ground).toBe('oxygen');
    expect(world.describe(at(0, 2)).ground).toBe('free');
    expect(robot.oxygen).toBe(29);
    for (let i = 0; i < 29; i++) robot.useOxygen();
    expect(robot.heldItem).toBeNull();
    expect(robot.oxygen).toBe(0);
  });

  it('corta com o machado adequado à frente e guarda madeira sem largar troncos', () => {
    const { world, simulation } = setup({ position: at(2, 1) });
    const robot = simulation.fleet.robot(1);
    world.plantTree([at(2, 2), at(2, 3)], 0, 'hardwood');
    robot.applyUpgrade('axe');
    expect(run(simulation, `hold('axe'); chop()`)).toContainEqual(
      expect.objectContaining({ reason: 'noTool' }),
    );
    robot.applyUpgrade('axe');
    expect(run(simulation, `turnRight(); chop()`)).toContainEqual(
      expect.objectContaining({ reason: 'nothing' }),
    );
    run(simulation, `turnLeft(); chop()`);
    expect(robot.cargo.count('hardwood')).toBe(2);
    expect(world.itemAt(at(2, 2))).toBeNull();
    expect(world.placeItem(at(2, 3), 'copper')).toBe(false);
    expect(world.placeItem(at(2, 3), 'log')).toBe(false);
  });

  it.each([
    { initialLogs: 3, dropped: 1 },
    { initialLogs: 4, dropped: 2 },
  ])(
    'deixa $dropped tronco(s) no chão quando a carga não comporta toda a madeira',
    ({ initialLogs, dropped }) => {
      const position = at(2, 1);
      const tree = at(2, 2);
      const { world, simulation } = setup({ cargo: 1, position });
      const robot = simulation.fleet.robot(1);
      world.plantTree([tree, at(2, 3)], 0, 'log');
      robot.applyUpgrade('axe');
      for (let index = 0; index < initialLogs; index++) robot.cargo.add('log');

      expect(run(simulation, "hold('axe'); chop()")).toContainEqual(
        expect.objectContaining({ kind: 'chopped', logs: 2, dropped }),
      );
      expect(world.isBlocked(tree)).toBe(false);
      expect(robot.cargo.count('log')).toBe(4);
      expect(world.itemAt(position)).toBe('log');

      const restored = Simulation.restore(simulation.snapshot(), () => 0.5);
      const restoredRobot = restored.fleet.robot(1);
      expect(restoredRobot.cargo.take({ log: dropped })).toBe(true);
      run(restored, 'collect();'.repeat(dropped));
      expect(restoredRobot.cargo.count('log')).toBe(4);
      expect(restored.world.itemAt(position)).toBeNull();
    },
  );

  it('analisa uma pilha e coleta o tipo escolhido sem remover os demais itens', () => {
    const position = at(2, 1);
    const { world, simulation } = setup({ position });
    expect(world.placeItem(position, 'branch')).toBe(true);
    world.dropItem(position, 'log');
    world.dropItem(position, 'stone');

    const events = run(
      simulation,
      `
      print(analyze());
      print(analyze(2, 1));
      print(nearestItem('stone').position);
      collect('log');
      collect('log');
      collect();
    `,
    );
    expect(
      events
        .filter((event) => event.kind === 'printed')
        .map((event) => event.text),
    ).toEqual(['[branch, log, stone]', '[branch, log, stone]', '(2, 1)']);
    expect(
      events
        .filter((event) => event.kind === 'collected')
        .map((event) => event.item),
    ).toEqual(['log', 'branch']);
    expect(events).toContainEqual(
      expect.objectContaining({
        kind: 'failed',
        action: 'collect',
        reason: 'nothing',
      }),
    );
    expect(world.itemsAt(position)).toEqual(['stone']);
  });

  it('usa as posições das listas da carga, armazém e chão para mover unidades', () => {
    const { world, simulation } = setup();
    const robot = simulation.fleet.robot(1);
    world.warehouse.add('branch');
    world.warehouse.add('log');
    world.warehouse.add('stone');
    world.dropItem(world.base, 'branch');
    world.dropItem(world.base, 'stone');
    world.dropItem(world.base, 'branch');

    const events = run(
      simulation,
      `
      for (let item of warehouseItems()) print(item);
      collect(2);
      print(analyze());
      withdraw(2);
      discard(1);
      discardWarehouse(1);
      collect(3);
      discard(9);
    `,
    );
    expect(
      events
        .filter((event) => event.kind === 'printed')
        .map((event) => event.text),
    ).toEqual(['branch', 'stone', 'log', '[branch, stone]']);
    expect(events).toContainEqual(
      expect.objectContaining({
        kind: 'failed',
        action: 'discard',
        reason: 'nothing',
      }),
    );
    expect(world.warehouse.list()).toEqual(['branch']);
    expect(robot.cargo.list()).toEqual(['branch', 'stone']);
    expect(world.itemsAt(world.base)).toEqual(['branch', 'stone', 'log']);
  });

  it('instala uma estação à frente e fabrica sobre ela usando a carga', () => {
    const { world, simulation } = setup({ cargo: 2 });
    for (let i = 0; i < 2; i++) {
      world.warehouse.add('log');
      world.warehouse.add('stone');
    }
    const robot = simulation.fleet.robot(1);
    robot.cargo.add('branch');
    run(simulation, `craft('workbench'); hold('workbench'); buildWorkbench()`);
    expect(world.isWorkbench(at(0, 1))).toBe(true);
    robot.cargo.add('stone');
    run(simulation, `forward(); craft('hoe')`);
    expect(robot.cargo.count('hoe')).toBe(1);
    expect(robot.cargo.used).toBe(1);
  });

  it('constrói a ponte na margem com madeira e pedra, debitadas apenas no sucesso', () => {
    const { world, simulation } = setup();
    world.startColony();
    const { cargo } = simulation.fleet.robot(1);
    const crossing = at(1, 0);
    run(simulation, 'turnRight(); buildBridge()');
    expect(world.isBlocked(crossing)).toBe(true);
    for (let i = 0; i < 8; i++) cargo.add('log');
    for (let i = 0; i < 8; i++) cargo.add('stone');
    run(simulation, `hold('log'); turnLeft(); buildBridge()`);
    expect(cargo.count('log')).toBe(8);
    run(simulation, 'turnRight(); buildBridge(); forward()');
    expect(cargo.isEmpty).toBe(true);
    expect(world.describe(crossing).ground).toBe('bridge');
    expect(simulation.fleet.robot(1).position).toEqual(crossing);
  });

  it('impede remover uma ponte ocupada e bloqueia a entrada no rio quando ela sai', () => {
    const world = World.of(Grid.square(4));
    world.startColony();
    const crossing = at(1, 0);
    expect(world.build(crossing, 'bridge')).toBe(true);
    expect(world.nearRiver(at(0, 0))).toBe(true);
    const simulation = new Simulation(
      Fleet.place(world, [{ position: at(0, 0) }, { position: crossing }]),
    );
    const occupied = run(simulation, 'turnRight(); print(breakBridge())');
    expect(occupied).toContainEqual(
      expect.objectContaining({ kind: 'printed', text: 'false' }),
    );
    expect(world.describe(crossing).ground).toBe('bridge');
    simulation.loadScript(2, 'stepRight()');
    simulation.advance();
    expect(simulation.fleet.robot(2).position).toEqual(at(2, 0));
    const removed = run(simulation, 'print(breakBridge()); forward()');
    expect(removed).toContainEqual(
      expect.objectContaining({ kind: 'printed', text: 'true' }),
    );
    expect(removed).toContainEqual(
      expect.objectContaining({ kind: 'blocked', reason: 'obstacle' }),
    );
    expect(world.describe(crossing).ground).toBe('river');
    expect(simulation.fleet.robot(1).position).toEqual(at(0, 0));
  });

  it('cobra bateria só por ação bem-sucedida e recupera carga solar parado', () => {
    const { simulation } = setup({ battery: 1, solarEvery: 5 });
    const events = run(
      simulation,
      'forward(); forward(); wait(); wait(); wait(); wait()',
    );
    expect(
      events.some(
        (event) => event.kind === 'failed' && event.reason === 'noBattery',
      ),
    ).toBe(true);
    expect(simulation.fleet.robot(1).battery).toBe(1);
  });

  it('recharge devolve erro fora da base e zero quando já está cheia', () => {
    const away = setup({ position: at(2, 0) });
    expect(
      run(away.simulation, 'recharge()').some(
        (event) => event.kind === 'failed' && event.reason === 'notAtBase',
      ),
    ).toBe(true);
    const home = setup();
    expect(
      run(home.simulation, 'recharge()').some(
        (event) => event.kind === 'recharged' && event.added === 0,
      ),
    ).toBe(true);
  });

  it('coleta, trata casa vazia, compartimento cheio e descarrega parcialmente', () => {
    const { world, simulation } = setup({ cargo: 3, warehouse: 1 });
    world.placeItem(at(0, 0), 'stone');
    const events = run(simulation, 'collect(); collect()');
    expect(
      events.some(
        (event) => event.kind === 'failed' && event.reason === 'nothing',
      ),
    ).toBe(true);
    simulation.fleet.robot(1).cargo.add('branch');
    const unload = run(simulation, 'unload()');
    expect(
      unload.some((event) => event.kind === 'unloaded' && event.count === 1),
    ).toBe(true);
    expect(simulation.fleet.robot(1).cargo.count('stone')).toBe(1);
    const tooSmall = setup({ cargo: 0 });
    tooSmall.world.placeItem(at(0, 0), 'stone');
    expect(
      run(tooSmall.simulation, 'collect()').some(
        (event) => event.kind === 'failed' && event.reason === 'full',
      ),
    ).toBe(true);
  });

  it('rejeita coleta vazia e descarga vazia, fora da base e com armazém cheio', () => {
    const home = setup({ warehouse: 0 });
    const emptyEvents = run(home.simulation, 'collect(); unload()');
    expect(
      emptyEvents
        .filter((event) => event.kind === 'failed')
        .map((event) => event.reason),
    ).toEqual(['nothing', 'empty']);
    home.simulation.fleet.robot(1).cargo.add('branch');
    const fullEvents = run(home.simulation, 'unload()');
    expect(
      fullEvents.some(
        (event) => event.kind === 'failed' && event.reason === 'full',
      ),
    ).toBe(true);
    const away = setup({ position: at(2, 0) });
    away.simulation.fleet.robot(1).cargo.add('branch');
    expect(
      run(away.simulation, 'unload()').some(
        (event) => event.kind === 'failed' && event.reason === 'notAtBase',
      ),
    ).toBe(true);
  });

  it('exige picareta, respeita capacidade e minera jazida até esgotar', () => {
    const { world, simulation } = setup({ cargo: 3, position: at(2, 0) });
    world.addOre(at(2, 1), 1);
    expect(
      run(simulation, 'mine()').some(
        (event) => event.kind === 'failed' && event.reason === 'noTool',
      ),
    ).toBe(true);
    simulation.fleet.robot(1).applyUpgrade('pickaxe');
    simulation.fleet.robot(1).applyUpgrade('pickaxe');
    const mined = run(simulation, `hold('pickaxe'); mine()`);
    expect(
      mined.some((event) => event.kind === 'mined' && event.depleted),
    ).toBe(true);
    const full = setup({ cargo: 1, position: at(2, 0) });
    full.world.addOre(at(2, 1), 2);
    const floor = at(2, 0);
    full.world.placeItem(floor, 'branch');
    full.simulation.fleet.robot(1).cargo.add('log');
    full.simulation.fleet.robot(1).applyUpgrade('pickaxe');
    full.simulation.fleet.robot(1).applyUpgrade('pickaxe');
    expect(
      run(full.simulation, `hold('pickaxe'); mine(); mine()`),
    ).toContainEqual(
      expect.objectContaining({ kind: 'mined', dropped: true, depleted: true }),
    );
    const restored = Simulation.restore(full.simulation.snapshot(), () => 0.5);
    expect(restored.world.takeItem(floor)).toBe('branch');
    run(restored, `discard('log'); collect(); collect()`);
    expect(restored.fleet.robot(1).cargo.count('iron')).toBe(2);
    expect(restored.world.itemAt(floor)).toBeNull();
    const none = setup();
    none.simulation.fleet.robot(1).applyUpgrade('pickaxe');
    expect(
      run(none.simulation, `hold('pickaxe'); mine()`).some(
        (event) => event.kind === 'failed' && event.reason === 'nothing',
      ),
    ).toBe(true);
  });

  it('emite falhas e sucesso para upgrade pelo script', () => {
    const { world, simulation } = setup();
    expect(
      run(simulation, 'upgrade("pickaxe")').some(
        (event) => event.kind === 'failed' && event.reason === 'craftRequired',
      ),
    ).toBe(true);
    for (let i = 0; i < 3; i++) world.warehouse.add('branch');
    for (let i = 0; i < 2; i++) world.warehouse.add('stone');
    expect(
      run(simulation, 'craft("pickaxe")').some(
        (event) => event.kind === 'upgraded',
      ),
    ).toBe(true);
  });
});
