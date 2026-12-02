import { describe, expect, it } from 'vitest';
import { Inventory } from '../../../../src/domain/world/Inventory.js';
import { isItemKind, noItems } from '../../../../src/domain/world/Item.js';
import {
  isUpgradeKind,
  upgradeCost,
} from '../../../../src/domain/world/Upgrade.js';

describe('Inventory — RN25', () => {
  it('preenche quatro troncos por espaço e abre uma pilha para o quinto', () => {
    const inventory = new Inventory(2, { log: 3 });
    expect(inventory.add('log')).toBe(true);
    expect(inventory.used).toBe(1);
    expect(inventory.add('log')).toBe(true);
    expect(inventory.used).toBe(2);
    expect(inventory.fitsCount('log', 3)).toBe(true);
    expect(inventory.fitsCount('log', 4)).toBe(false);
    expect(inventory.add('stone')).toBe(false);
  });

  it('cresce, confere, tira e diz o que falta', () => {
    const inventory = new Inventory(4, { branch: 2 });
    inventory.grow(6);

    expect(inventory.capacity).toBe(10);
    expect(inventory.has({ branch: 2 })).toBe(true);
    expect(inventory.has({ branch: 3 })).toBe(false);
    expect(inventory.missing({ branch: 3, stone: 1 })).toEqual({
      ...noItems(),
      branch: 1,
      stone: 1,
      log: 0,
      hardwood: 0,
      ancientWood: 0,
      copper: 0,
      iron: 0,
      gold: 0,
      diamond: 0,
    });
    expect(inventory.take({ branch: 3 })).toBe(false);
    expect(inventory.take({ branch: 2 })).toBe(true);
    expect(inventory.isEmpty).toBe(true);
  });

  it('transfere apenas as pilhas que couberem', () => {
    const cargo = new Inventory(20, { branch: 2, log: 2 });
    const warehouse = new Inventory(1);

    expect(cargo.transferTo(warehouse)).toBe(2);
    expect(warehouse.counts()).toEqual({ ...noItems(), branch: 2 });
    expect(cargo.counts()).toEqual({ ...noItems(), log: 2 });
  });

  it('recusa capacidade inválida e itens que não cabem', () => {
    expect(() => new Inventory(-1)).toThrow(RangeError);
    expect(() => new Inventory(1.5)).toThrow(RangeError);
    expect(() => new Inventory(1, { log: 5 })).toThrow(RangeError);
  });

  it('reconhece os nomes dos itens e das melhorias', () => {
    expect(isItemKind('log')).toBe(true);
    expect(isItemKind('wood')).toBe(false);
    expect(isUpgradeKind('pickaxe')).toBe(true);
    expect(isUpgradeKind('laser')).toBe(false);
  });

  it('o nível n custa n vezes o custo do nível 1 — RN28', () => {
    expect(upgradeCost('battery', 2)).toEqual({
      ...noItems(),
      branch: 0,
      stone: 0,
      log: 0,
      hardwood: 2,
      ancientWood: 0,
      copper: 3,
      iron: 0,
      gold: 0,
      diamond: 0,
    });
  });
});
