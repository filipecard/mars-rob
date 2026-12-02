import type { MapDTO } from '../api/types.js';

export function routeCommands(
  map: MapDTO,
  target: { x: number; y: number },
): string | null {
  const key = (p: { x: number; y: number }) => `${String(p.x)},${String(p.y)}`;
  const known = new Set(map.explored.filter((c) => !c.blocked).map(key));
  const start = { x: map.robot.x, y: map.robot.y };
  if (!known.has(key(target))) return null;
  const queue = [start];
  const previous = new Map<string, { x: number; y: number } | null>([
    [key(start), null],
  ]);
  for (const at of queue) {
    if (key(at) === key(target)) break;
    for (const next of [
      { x: at.x + 1, y: at.y },
      { x: at.x - 1, y: at.y },
      { x: at.x, y: at.y + 1 },
      { x: at.x, y: at.y - 1 },
    ]) {
      if (known.has(key(next)) && !previous.has(key(next))) {
        previous.set(key(next), at);
        queue.push(next);
      }
    }
  }
  if (!previous.has(key(target))) return null;
  const path = [target];
  for (
    let parent = previous.get(key(target));
    parent;
    parent = previous.get(key(parent))
  ) {
    path.push(parent);
  }
  path.reverse();
  const dirs = { '0,1': 'N', '1,0': 'L', '0,-1': 'S', '-1,0': 'O' } as const;
  const order = ['N', 'L', 'S', 'O'];
  let facing = order.indexOf(map.robot.orientation);
  let commands = '';
  let from = start;
  for (const to of path.slice(1)) {
    const direction =
      dirs[key({ x: to.x - from.x, y: to.y - from.y }) as keyof typeof dirs];
    const desired = order.indexOf(direction);
    const delta = (desired - facing + 4) % 4;
    if (delta === 1) commands += 'D';
    else if (delta === 2) commands += 'DD';
    else if (delta === 3) commands += 'E';
    commands += 'N';
    facing = desired;
    from = to;
  }
  return commands;
}
