// Implements: FR-070, FR-074, plan 11.3. Pure: finds prize, money and contest wording that Phase 1 must not show (Art. II).

const FORBIDDEN = [
  'prizes',
  'prize',
  'win',
  'wins',
  'winner',
  'gift card',
  'entry fee',
  'paid',
  'real money',
  '$',
];

/** Returns each forbidden term found in the text, lower case, once, in list order. */
export function findForbiddenWords(text: string): string[] {
  return FORBIDDEN.filter((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Whole-word match: letters may not sit directly before or after the term. '$' has no letters to test.
    const pattern = new RegExp(`(?<![a-z])${escaped}(?![a-z])`, 'i');
    return pattern.test(text);
  });
}
