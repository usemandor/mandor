import type { RepoChange } from '@mandor/git';
import { describe, expect, it } from 'vitest';

import { changeOf, landingWith } from '../../src/repo/landing-together.js';

type Due = { change: RepoChange };

function outside(count: number): Due[] {
    return Array.from({ length: count }, (_, at) => ({
        change: { kind: 'outside-edit', path: `${String(at)}.yaml` },
    }));
}

const MINE: Due = { change: { kind: 'update-item', name: 'Mine' } };

describe('landingWith', () => {
    it('leaves each edit made outside by itself while they are twenty or fewer', () => {
        const due = outside(20);

        expect(due.map((one) => landingWith(one, due))).toEqual(due.map((one) => [one]));
    });

    it('takes them all along past that, and never an edit of the app', () => {
        const due = outside(21);
        const [first] = due;

        expect(landingWith(first ?? MINE, [MINE, ...due])).toEqual(due);
        expect(landingWith(MINE, [MINE, ...due])).toEqual([MINE]);
    });

    /** The one whose turn it is has no other: left out, its commit would never be made. */
    it('takes no more than five hundred, the one asked for always among them', () => {
        const due = outside(1200);
        const last = due.at(-1) ?? MINE;
        const landing = landingWith(last, due);

        expect(landing).toHaveLength(500);
        expect(landing).toContain(last);
    });
});

describe('changeOf', () => {
    it('is the change of the only one, or how many there are', () => {
        expect(changeOf([MINE])).toEqual(MINE.change);
        expect(changeOf(outside(30))).toEqual({ kind: 'outside-edits', count: 30 });
    });
});
