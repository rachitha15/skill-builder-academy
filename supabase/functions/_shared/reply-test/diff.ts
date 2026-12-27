export interface Piece {
  text: string;
  /** Not in the earlier draft at this point. */
  changed: boolean;
}

const same = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}’]/gu, "");

/** Marks the words of `after` that aren't carried over, in order, from `before`. Joined, the pieces are exactly `after`. */
export function changedWords(before: string, after: string): Piece[] {
  const a = before.split(/\s+/).filter(Boolean).map(same);
  // Keeps the spaces and line breaks.
  const tokens = after.split(/(\s+)/).filter(Boolean);
  const words = tokens.filter((t) => t.trim());
  const b = words.map(same);
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  }
  const kept = new Set<number>();
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      kept.add(j);
      i++;
      j++;
    } else if (common[i + 1][j] >= common[i][j + 1]) i++;
    else j++;
  }

  const pieces: Piece[] = [];
  let word = -1;
  for (let t = 0; t < tokens.length; t++) {
    const space = !tokens[t].trim();
    if (!space) word++;
    // A space inside a run of changed words is part of the run. A line break never is.
    const changed = space ? !tokens[t].includes("\n") && word >= 0 && !kept.has(word) && word + 1 < words.length && !kept.has(word + 1) : !kept.has(word);
    const last = pieces[pieces.length - 1];
    if (last && last.changed === changed) last.text += tokens[t];
    else pieces.push({ text: tokens[t], changed });
  }
  return pieces;
}
