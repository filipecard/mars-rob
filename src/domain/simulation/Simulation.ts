import { Fleet } from '../entities/Fleet.js';
import type { Robot, RobotSettings, RobotSnapshot } from '../entities/Robot.js';
import { CollisionError } from '../errors/CollisionError.js';
import { NotAdjacentError } from '../errors/NotAdjacentError.js';
import { ObstacleError } from '../errors/ObstacleError.js';
import { OutOfGridError } from '../errors/OutOfGridError.js';
import { UnknownRobotError } from '../errors/UnknownRobotError.js';
import type { Action } from '../script/host.js';
import { ScriptProcess } from '../script/interpreter.js';
import { ScriptSyntaxError } from '../script/ScriptError.js';
import type { Random } from '../services/random.js';
import { Command } from '../value-objects/Command.js';
import { step } from '../value-objects/Direction.js';
import { toAbsolute, type Orientation } from '../value-objects/Orientation.js';
import type { Position } from '../value-objects/Position.js';
import type { ItemCounts, ItemKind } from '../world/Item.js';
import {
  purchaseUpgrade,
  type UpgradeCheck,
} from '../world/purchaseUpgrade.js';
import type { UpgradeKind } from '../world/Upgrade.js';
import { World, type WorldSnapshot } from '../world/World.js';
import { BRIDGE_COST, RECIPES } from '../world/Colony.js';
import { FleetRobotHost } from './FleetRobotHost.js';
import { OrderProgram, type Program } from './Program.js';

export type ProgramKind = Program['kind'];

export type BlockReason = 'edge' | 'obstacle' | 'robot';

export type ShareFailure = 'notAdjacent' | 'unknownRobot' | 'self';

export type ActionKind = Action['kind'];

// Por que uma ação (que não é andar nem compartilhar) não deu certo
export type FailReason =
  // RN24: carga insuficiente para a ação
  | 'noBattery'
  // RN23: só dá para fazer na base
  | 'notAtBase'
  // RN25/RN27: nada para pegar ou minerar
  | 'nothing'
  // RN25: não cabe no compartimento ou no armazém
  | 'full'
  // RN25: compartimento vazio
  | 'empty'
  // RN27: falta a picareta
  | 'noTool'
  | 'wrongItem'
  | 'craftRequired'
  // RN28
  | 'maxLevel'
  | 'missing';

// O que aconteceu com um robô num tick
export type SimulationEvent = { tick: number; robot: number } & (
  | { kind: 'moved'; position: Position; orientation: Orientation }
  | { kind: 'turned'; position: Position; orientation: Orientation }
  | { kind: 'waited' }
  | {
      kind: 'blocked';
      reason: BlockReason;
      at: Position;
      // RN15: o robô que estava no caminho
      other: number | null;
    }
  | { kind: 'shared'; to: number; added: number }
  | { kind: 'shareFailed'; to: number; reason: ShareFailure }
  // RN20: quantas casas o robô deixou de conhecer
  | { kind: 'forgot'; forgotten: number }
  // RN24
  | { kind: 'recharged'; added: number; battery: number }
  // RN25
  | { kind: 'collected'; item: ItemKind }
  | { kind: 'discarded'; item: ItemKind; count: number }
  | { kind: 'inventoryCleared'; count: number }
  | { kind: 'warehouseDiscarded'; item: ItemKind; count: number }
  | { kind: 'withdrawn'; item: ItemKind; count: number }
  | { kind: 'unloaded'; count: number }
  // RN27
  | {
      kind: 'mined';
      item: ItemKind;
      at: Position;
      depleted: boolean;
      dropped?: true;
    }
  | { kind: 'rockMined'; at: Position; dropped?: true }
  | {
      kind: 'chopped';
      logs: number;
      wood?: ItemKind;
      at: Position;
      dropped?: number;
    }
  // RN28
  | { kind: 'upgraded'; upgrade: UpgradeKind; level: number }
  | { kind: 'failed'; action: ActionKind; reason: FailReason }
  | { kind: 'printed'; text: string }
  | { kind: 'finished' }
  | { kind: 'error'; message: string; line: number; column: number }
);

// Evento sem o tick e o robô, que a simulação preenche
type EventBody = SimulationEvent extends infer E
  ? E extends SimulationEvent
    ? Omit<E, 'tick' | 'robot'>
    : never
  : never;

// RN03: letra do passo relativo de cada ação de movimento
const MOVES = {
  forward: 'N',
  backward: 'S',
  stepRight: 'L',
  stepLeft: 'O',
} as const;

const TURNS = { turnRight: 'D', turnLeft: 'E' } as const;

// RN24: carga gasta por ação (as que não aparecem não gastam)
export const ACTION_COSTS: Readonly<Partial<Record<ActionKind, number>>> = {
  forward: 1,
  backward: 1,
  stepRight: 1,
  stepLeft: 1,
  shareMap: 1,
  collect: 1,
  discard: 1,
  discardAll: 1,
  discardWarehouse: 1,
  withdraw: 1,
  mine: 3,
  chop: 3,
};

interface Running {
  program: Program;
  lastActionSucceeded: boolean;
  // RN30: o texto do script, para salvar
  source: string | null;
}

// RN30: tudo o que é preciso para continuar a simulação depois
export interface SimulationSnapshot {
  version: 1;
  tick: number;
  seed: number | null;
  world: WorldSnapshot;
  robotSettings: RobotSettings;
  robots: RobotSnapshot[];
  // Scripts que estavam rodando: recomeçam do início ao carregar
  scripts: { robot: number; source: string }[];
}

// RN17: o relógio. A cada tick, cada robô com programa executa no máximo 1 ação,
// em ordem de ID; depois o mundo anda (RN26, RN27) e os robôs atualizam a visão.
// Sensores e contas do script não gastam tick.
export class Simulation {
  readonly fleet: Fleet;
  // A semente que gerou o mundo (null se não se sabe)
  readonly seed: number | null;
  readonly #running = new Map<number, Running>();
  #tick = 0;
  #events: SimulationEvent[] = [];

  constructor(fleet: Fleet, { seed = null }: { seed?: number | null } = {}) {
    this.fleet = fleet;
    this.seed = seed;
  }

  // RN30: volta ao estado salvo. Scripts com erro de sintaxe ficam de fora.
  static restore(snapshot: SimulationSnapshot, random: Random): Simulation {
    const world = World.restore(snapshot.world, random);
    const fleet = Fleet.restore(world, snapshot.robots, snapshot.robotSettings);
    const simulation = new Simulation(fleet, { seed: snapshot.seed });
    simulation.#tick = snapshot.tick;
    for (const { robot, source } of snapshot.scripts) {
      try {
        simulation.loadScript(robot, source);
      } catch (error) {
        if (!(error instanceof ScriptSyntaxError)) {
          throw error;
        }
      }
    }
    return simulation;
  }

  snapshot(): SimulationSnapshot {
    const [first] = this.fleet.robots;
    return {
      version: 1,
      tick: this.#tick,
      seed: this.seed,
      world: this.world.snapshot(),
      robotSettings: (first as Robot).settings,
      robots: this.fleet.robots.map((robot) => robot.snapshot()),
      scripts: this.running.flatMap((robot) => {
        const source = this.#running.get(robot)?.source ?? null;
        return source === null ? [] : [{ robot, source }];
      }),
    };
  }

  get world(): World {
    return this.fleet.world;
  }

  // Quantos ticks já passaram
  get tick(): number {
    return this.#tick;
  }

  // IDs dos robôs com programa, em ordem
  get running(): number[] {
    return this.fleet.ids.filter((id) => this.#running.has(id));
  }

  get idle(): boolean {
    return this.#running.size === 0;
  }

  programOf(id: number): ProgramKind | null {
    this.fleet.robot(id);
    return this.#running.get(id)?.program.kind ?? null;
  }

  // RN18: troca o programa do robô por um script. Erro de sintaxe: ScriptSyntaxError,
  // e o programa anterior continua.
  loadScript(id: number, source: string): void {
    this.fleet.robot(id);
    const host = new FleetRobotHost(this.fleet, id, (text) => {
      this.#emit(id, { kind: 'printed', text });
      this.world.tutorialStep(0);
    });
    const process = ScriptProcess.compile(source, host);
    this.#start(
      id,
      {
        kind: 'script',
        next: (lastActionSucceeded) => process.next(lastActionSucceeded),
      },
      source,
    );
  }

  // RN17: uma ordem direta entra na fila do robô. Se ele estava rodando um
  // script, o script é substituído.
  giveOrder(id: number, actions: readonly Action[]): void {
    this.fleet.robot(id);
    const current = this.#running.get(id)?.program;
    if (current instanceof OrderProgram) {
      current.append(actions);
      return;
    }
    this.#start(id, new OrderProgram(actions), null);
  }

  // Encerra o programa do robô; devolve se havia um
  stop(id: number): boolean {
    this.fleet.robot(id);
    return this.#running.delete(id);
  }

  // RN20: o operador apaga o mapa do robô, fora dos ticks (não gasta tick nem
  // mexe no programa). Devolve quantas casas ele deixou de conhecer.
  forgetMap(id: number): number {
    return this.fleet.robot(id).forgetMap();
  }

  // RN28: o operador faz uma melhoria, fora dos ticks
  upgrade(id: number, kind: UpgradeKind): UpgradeCheck {
    return purchaseUpgrade(this.world, this.fleet.robot(id), kind);
  }

  // RN17: avança 1 tick e devolve o que aconteceu com os robôs
  advance(): SimulationEvent[] {
    this.#tick++;
    this.#events = [];
    for (const id of this.running) {
      const running = this.#running.get(id);
      if (running === undefined) {
        continue;
      }
      const step = running.program.next(running.lastActionSucceeded);
      switch (step.kind) {
        case 'action':
          running.lastActionSucceeded = this.#apply(id, step.action);
          break;
        case 'finished':
          this.#running.delete(id);
          this.#emit(id, { kind: 'finished' });
          break;
        case 'error':
          this.#running.delete(id);
          this.#emit(id, {
            kind: 'error',
            message: step.error.reason,
            ...step.error.location,
          });
          break;
      }
    }
    // RN26, RN27: o mundo anda; nada cresce em cima de um robô
    this.world.advance(
      (position) => this.fleet.robotAt(position) !== undefined,
    );
    if (this.world.warehouse.has({ branch: 7, stone: 4 }))
      this.world.tutorialStep(2);
    if (
      this.fleet.robots.some((robot) => robot.hasPickaxe && robot.axeLevel > 0)
    )
      this.world.tutorialStep(3);
    for (const robot of this.fleet.robots) {
      robot.endTick();
      robot.refreshView();
    }
    return this.#events;
  }

  #start(id: number, program: Program, source: string | null): void {
    this.#running.set(id, { program, lastActionSucceeded: true, source });
  }

  #emit(robot: number, event: EventBody): void {
    this.#events.push({ tick: this.#tick, robot, ...event });
  }

  // RN24: confere a carga, aplica a ação e só cobra se ela deu certo
  #apply(id: number, action: Action): boolean {
    const robot = this.fleet.robot(id);
    let cost = ACTION_COSTS[action.kind] ?? 0;
    if (action.kind in MOVES && robot.terrain.movementCost !== undefined) {
      const destination = step(
        robot.position,
        toAbsolute(robot.orientation, MOVES[action.kind as keyof typeof MOVES]),
      );
      cost = robot.terrain.movementCost(destination);
    }
    if (!robot.canAfford(cost)) {
      this.#fail(id, action.kind, 'noBattery');
      return false;
    }
    const succeeded = this.#perform(id, robot, action);
    if (succeeded) {
      robot.spend(cost);
    }
    return succeeded;
  }

  #perform(id: number, robot: Robot, action: Action): boolean {
    switch (action.kind) {
      case 'hold':
        return (
          (typeof action.item === 'number'
            ? robot.selectQuickSlot(action.item - 1)
            : robot.selectQuickSlot(
                robot.quickInventory.selected,
                action.item,
              )) || this.#fail(id, 'hold', 'wrongItem')
        );
      case 'forward':
      case 'backward':
      case 'stepRight':
      case 'stepLeft':
        return this.#move(id, MOVES[action.kind]);
      case 'turnRight':
      case 'turnLeft': {
        const turned = this.fleet.move(id, Command.parse(TURNS[action.kind]));
        this.#emit(id, {
          kind: 'turned',
          position: turned.position,
          orientation: turned.orientation,
        });
        return true;
      }
      case 'wait':
        this.#emit(id, { kind: 'waited' });
        return true;
      case 'shareMap':
        return this.#share(id, action.to);
      case 'forgetMap':
        this.#emit(id, { kind: 'forgot', forgotten: robot.forgetMap() });
        return true;
      case 'recharge':
        return this.#recharge(id, robot);
      case 'collect':
        return this.#collect(id, robot, action.item);
      case 'discard': {
        const item =
          typeof action.item === 'number'
            ? robot.cargo.list()[action.item]
            : action.item;
        if (item === undefined || robot.cargo.count(item) < action.count) {
          return this.#fail(id, 'discard', 'nothing');
        }
        if (typeof action.item === 'number') {
          this.world.dropItem(robot.position, item);
        } else if (
          !this.world.placeItemsNearby(
            robot.position,
            Array.from({ length: action.count }, () => item),
            (position) =>
              this.fleet.robots.some((occupant) =>
                occupant.position.equals(position),
              ),
          )
        ) {
          return this.#fail(id, 'discard', 'full');
        }
        robot.cargo.take({ [item]: action.count });
        robot.refreshView();
        this.#emit(id, { kind: 'discarded', item, count: action.count });
        return true;
      }
      case 'discardAll': {
        if (robot.cargo.isEmpty) return this.#fail(id, 'discardAll', 'empty');
        const items = robot.cargo.list();
        const count = items.length;
        if (
          !this.world.placeItemsNearby(robot.position, items, (position) =>
            this.fleet.robots.some((occupant) =>
              occupant.position.equals(position),
            ),
          )
        ) {
          return this.#fail(id, 'discardAll', 'full');
        }
        robot.cargo.clear();
        robot.refreshView();
        this.#emit(id, { kind: 'inventoryCleared', count });
        return true;
      }
      case 'withdraw':
        return this.#withdraw(id, robot, action.item, action.count);
      case 'discardWarehouse':
        return this.#discardWarehouse(id, robot, action.item, action.count);
      case 'unload':
        return this.#unload(id, robot);
      case 'mine':
        return this.#mine(id, robot);
      case 'chop':
        return this.#chop(id, robot);
      case 'craft': {
        const recipe = RECIPES.find(
          (entry) => entry.product === action.product,
        );
        const atBase = this.world.isBase(robot.position);
        if (
          !recipe ||
          action.product === 'bridge' ||
          !this.world.knowsRecipe(recipe)
        )
          return this.#fail(id, 'craft', 'missing');
        if (
          !atBase &&
          (recipe.station === 'base' || !this.world.isWorkbench(robot.position))
        ) {
          return this.#fail(id, 'craft', 'notAtBase');
        }
        const materials = atBase ? this.world.warehouse : robot.cargo;
        if (action.product === 'axe' || action.product === 'pickaxe') {
          if (
            (action.product === 'axe' ? robot.axeLevel : robot.pickaxeLevel) > 0
          ) {
            return this.#fail(id, 'craft', 'maxLevel');
          }
          if (!materials.take(recipe.ingredients))
            return this.#fail(id, 'craft', 'missing');
          robot.applyUpgrade(action.product);
          this.#emit(id, {
            kind: 'upgraded',
            upgrade: action.product,
            level: 1,
          });
          return true;
        }
        const quantity = recipe.quantity ?? 1;
        if (!materials.has(recipe.ingredients))
          return this.#fail(id, 'craft', 'missing');
        const cargoChange = atBase
          ? {}
          : Object.fromEntries(
              Object.entries(recipe.ingredients).map(([item, count]) => [
                item,
                -count,
              ]),
            );
        if (
          !robot.cargo.fitsItems({ ...cargoChange, [action.product]: quantity })
        )
          return this.#fail(id, 'craft', 'full');
        materials.take(recipe.ingredients);
        for (let index = 0; index < quantity; index++)
          robot.cargo.add(action.product);
        return true;
      }
      case 'research':
        if (!this.world.isBase(robot.position))
          return this.#fail(id, 'research', 'notAtBase');
        return (
          this.world.research(action.item) ||
          this.#fail(id, 'research', 'missing')
        );
      case 'captureWater':
        if (!this.world.nearRiver(robot.position))
          return this.#fail(id, 'captureWater', 'nothing');
        if (!robot.cargo.add('water'))
          return this.#fail(id, 'captureWater', 'full');
        return true;
      case 'buildOxygen':
        if (!robot.heldCylinder)
          return this.#fail(id, action.kind, 'wrongItem');
        if (!this.world.build(robot.position, 'oxygen'))
          return this.#fail(id, action.kind, 'nothing');
        robot.useOxygen();
        robot.refreshView();
        if (this.world.colonyProgress?.oxygen) this.world.tutorialStep(5);
        return true;
      case 'buildBridge':
        if (robot.heldItem !== 'log')
          return this.#fail(id, action.kind, 'wrongItem');
        return this.#build(id, robot, action.kind, BRIDGE_COST, 'bridge');
      case 'breakBridge': {
        const front = step(robot.position, toAbsolute(robot.orientation, 'N'));
        if (
          this.fleet.robotAt(front) !== undefined ||
          this.world.itemAt(front) !== null ||
          !this.world.breakBridge(front)
        )
          return this.#fail(id, action.kind, 'nothing');
        robot.refreshView();
        return true;
      }
      case 'buildPump':
        return this.#build(id, robot, action.kind, { pump: 1 }, 'pump');
      case 'layPipe':
        return this.#build(id, robot, action.kind, { pipe: 1 }, 'pipe');
      case 'buildWorkbench':
        return this.#build(
          id,
          robot,
          action.kind,
          { workbench: 1 },
          'workbench',
        );
      case 'till':
        if (!robot.cargo.has({ hoe: 1 }))
          return this.#fail(id, 'till', 'noTool');
        if (robot.heldItem !== 'hoe')
          return this.#fail(id, 'till', 'wrongItem');
        return (
          this.world.till(robot.position) || this.#fail(id, 'till', 'nothing')
        );
      case 'plant':
        if (!robot.cargo.has({ [action.seed]: 1 }))
          return this.#fail(id, 'plant', 'missing');
        if (robot.heldItem !== action.seed)
          return this.#fail(id, 'plant', 'wrongItem');
        if (!this.world.sow(robot.position, action.seed))
          return this.#fail(id, 'plant', 'nothing');
        return robot.cargo.take({ [action.seed]: 1 });
      case 'water':
        if (!robot.cargo.has({ water: 1 }))
          return this.#fail(id, 'water', 'missing');
        if (robot.heldItem !== 'water')
          return this.#fail(id, 'water', 'wrongItem');
        if (!this.world.water(robot.position))
          return this.#fail(id, 'water', 'nothing');
        return robot.cargo.take({ water: 1 });
      case 'harvest': {
        const plot = this.world.plotAt(robot.position);
        const seed = plot?.seed;
        if (!seed || plot.growth < 6)
          return this.#fail(id, 'harvest', 'nothing');
        const food = seed === 'wheatSeed' ? 'wheat' : 'bean';
        if (!robot.cargo.fitsItems({ [seed]: 1, [food]: 1 }))
          return this.#fail(id, 'harvest', 'full');
        this.world.harvest(robot.position);
        robot.cargo.add(food);
        robot.cargo.add(seed);
        return true;
      }
      case 'upgrade': {
        const result = purchaseUpgrade(this.world, robot, action.upgrade);
        if (!result.ok) {
          return this.#fail(id, 'upgrade', result.reason);
        }
        this.#emit(id, {
          kind: 'upgraded',
          upgrade: action.upgrade,
          level: result.level,
        });
        return true;
      }
    }
  }

  #build(
    id: number,
    robot: Robot,
    action: ActionKind,
    materials: Partial<ItemCounts>,
    ground: 'bridge' | 'pump' | 'pipe' | 'workbench',
  ): boolean {
    const front = step(robot.position, toAbsolute(robot.orientation, 'N'));
    if (!robot.cargo.has(materials)) return this.#fail(id, action, 'missing');
    if (ground !== 'bridge' && robot.heldItem !== ground)
      return this.#fail(id, action, 'wrongItem');
    if (
      this.fleet.robotAt(front) !== undefined ||
      !this.world.build(front, ground)
    )
      return this.#fail(id, action, 'nothing');
    robot.cargo.take(materials);
    robot.refreshView();
    return true;
  }

  // RN04/RN09/RN15: um passo, validado como antes; se não dá, o robô fica onde está
  #move(id: number, letter: string): boolean {
    try {
      const robot = this.fleet.move(id, Command.parse(letter));
      this.world.tutorialStep(1);
      if (this.world.isBase(robot.position) && robot.cargo.count('water') > 0)
        this.world.tutorialStep(4);
      this.#emit(id, {
        kind: 'moved',
        position: robot.position,
        orientation: robot.orientation,
      });
      return true;
    } catch (error) {
      if (error instanceof OutOfGridError) {
        this.#block(id, 'edge', error.position, null);
      } else if (error instanceof ObstacleError) {
        this.#block(id, 'obstacle', error.position, null);
      } else if (error instanceof CollisionError) {
        this.#block(id, 'robot', error.position, error.robotId);
      } else {
        throw error;
      }
      return false;
    }
  }

  #block(
    id: number,
    reason: BlockReason,
    at: Position,
    other: number | null,
  ): void {
    this.#emit(id, { kind: 'blocked', reason, at, other });
  }

  // Emite a falha e devolve false, para encerrar a ação numa linha
  #fail(id: number, action: ActionKind, reason: FailReason): false {
    this.#emit(id, { kind: 'failed', action, reason });
    return false;
  }

  // RN16
  #share(id: number, to: number): boolean {
    if (to === id) {
      this.#emit(id, { kind: 'shareFailed', to, reason: 'self' });
      return false;
    }
    try {
      const added = this.fleet.shareMap(id, to);
      this.#emit(id, { kind: 'shared', to, added });
      return true;
    } catch (error) {
      if (error instanceof NotAdjacentError) {
        this.#emit(id, { kind: 'shareFailed', to, reason: 'notAdjacent' });
      } else if (error instanceof UnknownRobotError) {
        this.#emit(id, { kind: 'shareFailed', to, reason: 'unknownRobot' });
      } else {
        throw error;
      }
      return false;
    }
  }

  // RN24
  #recharge(id: number, robot: Robot): boolean {
    if (!this.world.isBase(robot.position)) {
      return this.#fail(id, 'recharge', 'notAtBase');
    }
    const added = robot.recharge();
    this.#emit(id, { kind: 'recharged', added, battery: robot.battery });
    return true;
  }

  // RN25: pega o item da casa onde o robô está
  #collect(id: number, robot: Robot, requested?: ItemKind | number): boolean {
    const items =
      requested === undefined ? null : this.world.itemsAt(robot.position);
    const item =
      requested === undefined
        ? this.world.itemAt(robot.position)
        : typeof requested === 'number'
          ? items?.[requested]
          : items?.find((kind) => kind === requested);
    if (item == null) {
      return this.#fail(id, 'collect', 'nothing');
    }
    if (!robot.cargo.fits(item)) {
      return this.#fail(id, 'collect', 'full');
    }
    this.world.takeItem(robot.position, requested);
    robot.cargo.add(item);
    robot.refreshView();
    this.#emit(id, { kind: 'collected', item });
    return true;
  }

  #withdraw(
    id: number,
    robot: Robot,
    selection: ItemKind | number,
    count: number,
  ): boolean {
    if (!this.world.isBase(robot.position)) {
      return this.#fail(id, 'withdraw', 'notAtBase');
    }
    const item =
      typeof selection === 'number'
        ? this.world.warehouse.list()[selection]
        : selection;
    if (item === undefined || this.world.warehouse.count(item) < count) {
      return this.#fail(id, 'withdraw', 'nothing');
    }
    if (!robot.cargo.fitsCount(item, count)) {
      return this.#fail(id, 'withdraw', 'full');
    }
    for (let index = 0; index < count; index++) robot.cargo.add(item);
    this.world.warehouse.take({ [item]: count });
    robot.refreshView();
    this.#emit(id, { kind: 'withdrawn', item, count });
    return true;
  }

  #discardWarehouse(
    id: number,
    robot: Robot,
    selection: ItemKind | number,
    count: number,
  ): boolean {
    if (!this.world.isBase(robot.position)) {
      return this.#fail(id, 'discardWarehouse', 'notAtBase');
    }
    const item =
      typeof selection === 'number'
        ? this.world.warehouse.list()[selection]
        : selection;
    if (item === undefined || this.world.warehouse.count(item) < count) {
      return this.#fail(id, 'discardWarehouse', 'nothing');
    }
    if (typeof selection === 'number') {
      this.world.dropItem(robot.position, item);
    } else {
      const dropped = Array.from({ length: count }, () => item);
      const placed = this.world.placeItemsNearby(
        this.world.base,
        dropped,
        (position) =>
          this.fleet.robots.some((occupant) =>
            occupant.position.equals(position),
          ),
      );
      if (!placed) return this.#fail(id, 'discardWarehouse', 'full');
    }
    this.world.warehouse.take({ [item]: count });
    robot.refreshView();
    this.#emit(id, { kind: 'warehouseDiscarded', item, count });
    return true;
  }

  // RN25: passa para o armazém tudo o que couber; true se o compartimento esvaziou
  #unload(id: number, robot: Robot): boolean {
    if (!this.world.isBase(robot.position)) {
      return this.#fail(id, 'unload', 'notAtBase');
    }
    if (robot.cargo.isEmpty) {
      return this.#fail(id, 'unload', 'empty');
    }
    const count = robot.cargo.transferTo(this.world.warehouse);
    if (count === 0) {
      return this.#fail(id, 'unload', 'full');
    }
    this.#emit(id, { kind: 'unloaded', count });
    return true;
  }

  // RN27: minera a jazida da frente; o minério vai direto para o compartimento
  #mine(id: number, robot: Robot): boolean {
    if (!robot.hasPickaxe) {
      return this.#fail(id, 'mine', 'noTool');
    }
    if (robot.heldItem !== 'pickaxe')
      return this.#fail(id, 'mine', 'wrongItem');
    const front = step(robot.position, toAbsolute(robot.orientation, 'N'));
    if (this.world.isOre(front)) {
      const mineral = this.world.oreMineral(front);
      const requiredLevel =
        mineral === 'diamond'
          ? 4
          : mineral === 'gold'
            ? 3
            : mineral === 'iron'
              ? 2
              : 1;
      if (robot.pickaxeLevel < requiredLevel)
        return this.#fail(id, 'mine', 'noTool');
      if (mineral === null) return this.#fail(id, 'mine', 'nothing');
      const result = this.world.mine(front);
      if (result === null) return this.#fail(id, 'mine', 'nothing');
      const stored = robot.cargo.add(result.item);
      if (!stored) this.world.dropItem(robot.position, result.item);
      robot.refreshView();
      this.#emit(id, {
        kind: 'mined',
        item: result.item,
        at: front,
        depleted: result.depleted,
        ...(stored ? {} : { dropped: true }),
      });
      return true;
    }
    if (!this.world.mineRock(front)) return this.#fail(id, 'mine', 'nothing');
    const stored = robot.cargo.add('stone');
    if (!stored) this.world.dropItem(robot.position, 'stone');
    robot.refreshView();
    this.#emit(id, {
      kind: 'rockMined',
      at: front,
      ...(stored ? {} : { dropped: true }),
    });
    return true;
  }

  // RN30: corta a árvore à frente e deixa o excedente de madeira sob o robô.
  #chop(id: number, robot: Robot): boolean {
    if (!robot.hasAxe) return this.#fail(id, 'chop', 'noTool');
    if (robot.heldItem !== 'axe') return this.#fail(id, 'chop', 'wrongItem');
    const front = step(robot.position, toAbsolute(robot.orientation, 'N'));
    const treeWood = this.world.treeWood(front);
    const requiredLevel =
      treeWood === 'ancientWood' ? 3 : treeWood === 'hardwood' ? 2 : 1;
    if (treeWood === null) return this.#fail(id, 'chop', 'nothing');
    if (robot.axeLevel < requiredLevel) return this.#fail(id, 'chop', 'noTool');
    const result = this.world.chop(front);
    if (result === null) return this.#fail(id, 'chop', 'nothing');
    let dropped = 0;
    for (let index = 0; index < result.logs; index++) {
      if (!robot.cargo.add(result.wood)) {
        this.world.dropItem(robot.position, result.wood);
        dropped++;
      }
    }
    robot.refreshView();
    this.#emit(id, {
      kind: 'chopped',
      ...result,
      at: front,
      ...(dropped > 0 ? { dropped } : {}),
    });
    return true;
  }
}
