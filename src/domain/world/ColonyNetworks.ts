import { keyOf, sideNeighbors } from '../value-objects/Obstacle.js';
import { Position } from '../value-objects/Position.js';
import type { Ground, Terrain } from './Terrain.js';

export interface OxygenAreas {
  cells: Set<string>;
  areas: number;
}

export function enclosedOxygenAreas(
  terrain: Pick<Terrain, 'min' | 'max' | 'contains'>,
  isWall: (position: Position) => boolean,
  hasWalls: boolean,
): OxygenAreas {
  const cells = new Set<string>();
  const seen = new Set<string>();
  let areas = 0;
  if (hasWalls) {
    for (let y = terrain.min; y <= terrain.max; y++) {
      for (let x = terrain.min; x <= terrain.max; x++) {
        const start = Position.create(x, y);
        if (seen.has(keyOf(start)) || isWall(start)) continue;
        const queue = [start];
        seen.add(keyOf(start));
        let leaks = false;
        for (const cell of queue) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const next = cell.translate(dx, dy);
              const key = keyOf(next);
              if (!terrain.contains(next)) leaks = true;
              else if (!seen.has(key) && !isWall(next)) {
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
  return { cells, areas };
}

export function irrigatedCells(
  grounds: ReadonlyMap<string, Ground>,
  wallPipes: ReadonlySet<string>,
  nearRiver: (position: Position) => boolean,
): Set<string> {
  const reached = new Set<string>();
  const queue = [...grounds]
    .filter(([key, ground]) => {
      if (ground !== 'pump') return false;
      const [x = 0, y = 0] = key.split(',').map(Number);
      return nearRiver(Position.create(x, y));
    })
    .map(([key]) => key);
  for (const position of queue) {
    const [x = 0, y = 0] = position.split(',').map(Number);
    for (const neighbor of sideNeighbors(Position.create(x, y))) {
      const key = keyOf(neighbor);
      if (reached.has(key)) continue;
      reached.add(key);
      if (grounds.get(key) === 'pipe' || wallPipes.has(key)) queue.push(key);
    }
  }
  return reached;
}
