// Traces to: NFR-014 (every requirement, decision and task ID in the shared documents is defined once).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { duplicateIds, hasConflictMarkers } from './docIds';

const read = (name: string) => readFileSync(join(__dirname, '../../docs', name), 'utf8');
const docs = ['constitution.md', 'spec.md', 'plan.md', 'tasks.md'];

describe('duplicateIds (NFR-014)', () => {
  it.each([
    ['requirement table rows', '| FR-101 | Sign-up |\n| FR-101 | Server sessions |', 'FR-101'],
    ['requirement list items', '- FR-101 A session MUST start.\n| FR-101 | Sign-up |', 'FR-101'],
    ['decision headings and bullets', '### ADR-010. Play page\n- ADR-010. Release stages.', 'ADR-010'],
    ['task lines', '- [ ] L-07 One\r\n- [x] L-07 Two', 'L-07'],
  ])('finds two %s with one ID', (_, text, id) => expect(duplicateIds([text])).toEqual([id]));

  it('ignores mentions that do not define an ID', () => {
    const text = '| FR-101 | See FR-102 |\n- [ ] FR-101 and FR-102 built and tested.\nSee ADR-010 and L-07.';
    expect(duplicateIds([text])).toEqual([]);
  });
});

describe('the shared documents (NFR-014)', () => {
  it('define every ID once', () => expect(duplicateIds(docs.map(read))).toEqual([]));

  it.each(docs)('%s has no unresolved merge markers', (name) => expect(hasConflictMarkers(read(name))).toBe(false));
});
