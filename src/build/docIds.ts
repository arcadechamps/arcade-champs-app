// Implements: NFR-014. Pure: finds IDs that two people (or agents) both defined in the shared documents.

/** A line defines an ID when it is a table row, a plain list item, a decision heading or a task box. */
const DEFINITIONS = [
  /^\| ((?:FR|NFR|PM|Q|D)-?\d+[a-z]?) \|/,
  /^- ((?:FR|NFR|PM)-\d+[a-z]?) /,
  /^(?:### |- )(ADR-\d+)[. ]/,
  /^- \[[ x]\] ([TL]-\d+[a-z]?) /,
];

export function duplicateIds(texts: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const line of texts.join('\n').split(/\r?\n/)) {
    for (const pattern of DEFINITIONS) {
      const id = pattern.exec(line)?.[1];
      if (!id) continue;
      if (seen.has(id)) duplicates.add(id);
      seen.add(id);
    }
  }
  return [...duplicates].sort();
}

export const hasConflictMarkers = (text: string): boolean => /^(<{7}|>{7}|={7}\r?$)/m.test(text);
