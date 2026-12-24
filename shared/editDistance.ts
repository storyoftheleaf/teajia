/**
 * Edit distance, abandoned the moment it is certain to exceed `max`.
 *
 * Bounded because this runs over every name the base holds, and because a
 * distance of nine is not a near miss and there is nothing to learn from
 * computing it exactly. The band check on the outer loop is the usual one: a row
 * whose best remaining cell already exceeds the budget cannot recover.
 */
export function editDistance(left: string, right: string, max: number): number {
  if (Math.abs(left.length - right.length) > max) return max + 1;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    let best = row;
    for (let column = 1; column <= right.length; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;
      const value = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + cost);
      current.push(value);
      if (value < best) best = value;
    }
    if (best > max) return max + 1;
    previous = current;
  }
  const distance = previous[right.length];
  return distance > max ? max + 1 : distance;
}
