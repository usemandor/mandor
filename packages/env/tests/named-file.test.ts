import { describe, expect, it } from 'vitest';

import { isFileAbsent, shownFileName } from '../src/lib/named-file.js';
import { fileChoices } from './support/file-choices.js';

const LOCAL = { local: { id: 'f1' }, value: '' };
const OLD = { value: 'files/0a1b/report.csv' };
const HERE = fileChoices({ chosen: new Map([['f1', 'photo.png']]) });

describe('a file as a field names it', () => {
    it('is the one chosen on this computer, or the path an older workspace wrote', () => {
        expect(shownFileName(HERE, LOCAL)).toBe('photo.png');
        expect(shownFileName(HERE, OLD)).toBe('report.csv');
        expect(shownFileName(fileChoices(), LOCAL)).toBe('');
        expect(shownFileName(fileChoices(), { value: '' })).toBe('');
    });

    it('is absent by its id when it was chosen here, and by its path when not', () => {
        const gone = fileChoices({ absent: new Set(['f1']), chosen: HERE.chosen });
        const moved = fileChoices({ absent: new Set(['files/0a1b/report.csv']) });

        expect(isFileAbsent(gone, LOCAL)).toBe(true);
        expect(isFileAbsent(moved, OLD)).toBe(true);
        expect(isFileAbsent(moved, { ...OLD, local: { id: 'f2' } })).toBe(true);
        expect(isFileAbsent(gone, OLD)).toBe(false);
    });
});
