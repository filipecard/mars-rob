import { keyOf } from '../value-objects/Obstacle.js';
import type { Position } from '../value-objects/Position.js';
import type { ColonySnapshot, FarmPlot, Seed } from './Colony.js';

export class FarmPlots {
  readonly #plots = new Map<string, FarmPlot>();

  get hasPlots(): boolean {
    return this.#plots.size > 0;
  }

  restore(plots: ColonySnapshot['plots']): void {
    for (const [key, plot] of plots) this.#plots.set(key, { ...plot });
  }

  snapshot(): ColonySnapshot['plots'] {
    return [...this.#plots].map(([key, plot]) => [key, { ...plot }]);
  }

  hasIrrigation(irrigated: ReadonlySet<string>): boolean {
    return [...this.#plots.keys()].some((key) => irrigated.has(key));
  }

  plotAt(position: Position): Readonly<FarmPlot> | undefined {
    return this.#plots.get(keyOf(position));
  }

  till(position: Position): boolean {
    const key = keyOf(position);
    if (this.#plots.has(key)) return false;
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
    return seed;
  }

  advance(
    irrigated: ReadonlySet<string>,
    oxygenated: ReadonlySet<string>,
  ): void {
    for (const [key, plot] of this.#plots) {
      if (irrigated.has(key)) plot.moisture = 6;
      if (
        oxygenated.has(key) &&
        plot.seed !== null &&
        plot.moisture > 0 &&
        plot.growth < 6
      ) {
        plot.growth++;
        plot.moisture--;
      }
    }
  }
}
