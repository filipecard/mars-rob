import { isItemKind } from '../../domain/world/Item.js';
import type { SimulationRepository } from '../ports/SimulationRepository.js';

export class SelectQuickSlot {
  constructor(private readonly simulations: SimulationRepository) {}

  async execute(id: number, slot: number, item: unknown): Promise<boolean> {
    const simulation = await this.simulations.get();
    if (!simulation.fleet.ids.includes(id)) return false;
    const robot = simulation.fleet.robot(id);
    if (item === undefined || item === null)
      return robot.selectQuickSlot(slot, item);
    if (
      typeof item !== 'string' ||
      (item !== 'axe' && item !== 'pickaxe' && !isItemKind(item))
    )
      return false;
    return robot.selectQuickSlot(slot, item);
  }
}
