import { describe, expect, it } from 'vitest';

import { activeGuideOf, guideAt } from '../../../src/components/tree/tree-guides.js';
import type { TreeLine } from '../../../src/components/tree/tree-line.js';

/** api > (token, v1 > (health)), users */
const LINES: readonly TreeLine[] = [
    { expanded: true, id: 'api', level: 1 },
    { id: 'token', level: 2 },
    { expanded: true, id: 'v1', level: 2 },
    { id: 'health', level: 3 },
    { id: 'users', level: 1 },
];

function choice(taken: string[], focused: string | null = null, followed: string | null = null) {
    return { focused, followed, taken: new Set(taken) };
}

describe('the guide kept in sight', () => {
    it('runs beside every line of the folder that holds what is taken', () => {
        expect(activeGuideOf(LINES, choice(['token']))).toEqual({ first: 1, last: 3, level: 1 });
        expect(activeGuideOf(LINES, choice(['health']))).toEqual({ first: 3, last: 3, level: 2 });
    });

    it('follows the focused line among the taken ones', () => {
        expect(activeGuideOf(LINES, choice(['token', 'health'], 'health'))?.level).toBe(2);
        expect(activeGuideOf(LINES, choice(['health'], 'token'))?.level).toBe(2);
    });

    it('stands for what the window shows when nothing is taken', () => {
        expect(activeGuideOf(LINES, choice([], null, 'health'))?.level).toBe(2);
    });

    it('is absent at the first level and with nothing chosen', () => {
        expect(activeGuideOf(LINES, choice(['users']))).toBeNull();
        expect(activeGuideOf(LINES, choice([]))).toBeNull();
    });

    it('names its column only on the lines it runs beside', () => {
        const guide = activeGuideOf(LINES, choice(['token']));

        expect([0, 1, 3, 4].map((index) => guideAt(guide, index))).toEqual([
            undefined,
            '1',
            '1',
            undefined,
        ]);
        expect(guideAt(null, 1)).toBeUndefined();
    });
});
