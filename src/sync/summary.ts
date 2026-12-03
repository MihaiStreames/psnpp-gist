import type { IList } from "../types.ts";

export interface IChangeSummary {
  games: number;
  added: number;
  removed: number;
  reordered: boolean;
  retagged: number;
  notes: number;
  settings: boolean;
}

const sameTags = (a: string[], b: string[]): boolean =>
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// what changed in `list` compared to `base` (base null = no common ancestor)
export function summarizeChanges(base: IList | null, list: IList): IChangeSummary {
  const summary: IChangeSummary = {
    games: list.games.length,
    added: 0,
    removed: 0,
    reordered: false,
    retagged: 0,
    notes: 0,
    settings: false,
  };
  if (base === null) return summary;

  const before = new Map(base.games.map(g => [g.id, g]));
  const now = new Set(list.games.map(g => g.id));

  for (const game of list.games) {
    const old = before.get(game.id);
    if (old === undefined) {
      summary.added++;
      continue;
    }
    if (!sameTags(old.tags, game.tags)) summary.retagged++;
    if (old.note !== game.note) summary.notes++;
  }

  summary.removed = base.games.filter(g => !now.has(g.id)).length;

  // order of the games present on both sides
  const keptNow = list.games.map(g => g.id).filter(id => before.has(id));
  const keptBefore = base.games.map(g => g.id).filter(id => now.has(id));
  summary.reordered = keptNow.join() !== keptBefore.join();

  summary.settings =
    base.name !== list.name ||
    base.note !== list.note ||
    base.orderBy !== list.orderBy ||
    base.direction !== list.direction ||
    JSON.stringify(base.tags) !== JSON.stringify(list.tags);

  return summary;
}
