// The 409 problems of HAGeo-409: how many there are of a kind, what a proof takes, and how three ways
// of proposing points compare.

import problems from '../data/problems.js';

export { problems };
export const count = kinds => problems.filter(([, kind]) => kinds.includes(kind)).length;

/** What a row of the table says about a problem, in words. */
export function tell([, kind, points]) {
  switch (kind) {
    case 'p':
      return 'follows from the theorems of the paper';
    case 'q':
      return 'follows with the squares of the lengths';
    case 's':
      return 'follows with the law of sines';
    case 'e':
      return 'follows with the squares, or with the law of sines';
    case 'b':
      return 'follows with the squares and the law of sines together';
    case 'n':
      return points > 1 ? `proved with ${points} new points` : 'proved with one new point';
    default:
      return 'still open';
  }
}

/** Attempts that every way had for a problem. */
export const LAST = 256;

/** The problems that do not follow from the theorems of the paper. */
export const open = problems.filter(([, kind]) => kind !== 'p');

/** The ways: a name, and `proved[n]`, the number of these problems that are proved after n attempts. */
export const ways = [['picture', 'the picture', 4], ['model', 'the language model', 5], ['luck', 'luck', 3]].map(
  ([key, name, column]) => {
    const proved = Array(LAST + 1).fill(0);
    for (const row of open) if (row[column]) for (let n = row[column]; n <= LAST; n++) proved[n]++;
    return { key, name, proved };
  },
);
