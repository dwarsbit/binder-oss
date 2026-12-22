/** The list with the entry at `from` moved to place `to`, counted in the list as it then is. */
export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = list.filter((_, index) => index !== from);
  next.splice(to, 0, list[from]);
  return next;
}

/**
 * The place a dragged row lands: the one, from `first` to `last`, whose top is
 * nearest to the row's own top. `tops` are the rows' tops before the drag.
 */
export function placeAt(
  tops: number[],
  top: number,
  first = 0,
  last = tops.length - 1,
): number {
  let place = first;
  for (let index = first; index <= last; index++)
    if (Math.abs(tops[index] - top) < Math.abs(tops[place] - top)) place = index;
  return place;
}
