import { describe, expect, it } from 'vitest';

import { composeText, type Pick, type TextChunk } from '../../src/text/compose-text.js';
import { asJson, offeringBoth } from '../../src/text/json-chunks.js';
import { isCleanJson } from '../../src/text/json-text.js';
import { textChunks } from '../../src/text/text-chunks.js';

function pretty(value: unknown): string {
    return JSON.stringify(value, null, 2);
}

function opened(base: unknown, ours: unknown, theirs: unknown): readonly TextChunk[] {
    return offeringBoth(textChunks(pretty(base), pretty(ours), pretty(theirs)) ?? []);
}

function offers(chunks: readonly TextChunk[]): boolean[] {
    return chunks.flatMap((chunk) => ('ours' in chunk ? [chunk.json?.both === true] : []));
}

function withAll(chunks: readonly TextChunk[], pick: Pick): unknown {
    return JSON.parse(composeText(chunks, () => pick));
}

describe('both sides of a clash in JSON', () => {
    it('are not offered where an object would name a key twice', () => {
        const base = { moneda: 'PEN', total: 1 };
        const chunks = opened(base, { moneda: 'USD', total: 1 }, { moneda: 'EUR', total: 1 });

        expect(offers(chunks)).toEqual([false]);
        expect(withAll(chunks, 'both')).toEqual({ moneda: 'USD', total: 1 });
    });

    it('are two keys when each added its own, with the comma between them', () => {
        const chunks = opened({ a: 1 }, { a: 1, b: 2 }, { a: 1, c: 3 });

        expect(offers(chunks)).toEqual([true]);
        expect(composeText(chunks, () => 'both')).toBe('{\n  "a": 1,\n  "b": 2,\n  "c": 3\n}');
    });

    it('are two elements when each added one to a list', () => {
        const chunks = opened(
            { items: [{ id: 0 }] },
            { items: [{ id: 0 }, { id: 1 }] },
            { items: [{ id: 0 }, { id: 2 }] },
        );

        expect(offers(chunks)).toEqual([true]);
        expect(withAll(chunks, 'both')).toEqual({ items: [{ id: 0 }, { id: 1 }, { id: 2 }] });
        expect(withAll(chunks, 'ours')).toEqual({ items: [{ id: 0 }, { id: 1 }] });
        expect(withAll(chunks, 'theirs')).toEqual({ items: [{ id: 0 }, { id: 2 }] });
    });

    it('are two texts of a list that is the whole body', () => {
        const chunks = opened(['a'], ['a', 'mine'], ['a', 'theirs']);

        expect(withAll(chunks, 'both')).toEqual(['a', 'mine', 'theirs']);
    });

    it('are not offered for the same key added with two values', () => {
        const chunks = opened({ a: 1 }, { a: 1, b: 2 }, { a: 1, b: 3 });

        expect(offers(chunks)).toEqual([false]);
    });

    it('are not offered where one side only took lines away', () => {
        const chunks = opened({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 3 });

        expect(offers(chunks)).not.toContain(true);
    });
});

describe('JSON with variables and comments', () => {
    const body = (...lines: string[]): string => ['{', ...lines, '}'].join('\n');
    const read = (base: string, ours: string, theirs: string): readonly TextChunk[] =>
        offeringBoth(textChunks(base, ours, theirs) ?? []);

    it('does not offer both where a variable written bare hid a key named twice', () => {
        const side = (moneda: string): string => body('  "id": {{id}},', `  "moneda": "${moneda}"`);
        const chunks = read(side('PEN'), side('USD'), side('EUR'));

        expect(offers(chunks)).toEqual([false]);
        expect(composeText(chunks, () => 'both')).toBe(side('USD'));
    });

    it('sets the comma between two entries that end in a variable', () => {
        const chunks = read(
            body('  "a": 1'),
            body('  "a": 1,', '  "b": {{b}}'),
            body('  "a": 1,', '  "c": {{c}}'),
        );

        expect(composeText(chunks, () => 'both')).toBe(
            body('  "a": 1,', '  "b": {{b}},', '  "c": {{c}}'),
        );
    });

    it('sets the comma before a comment, not inside it', () => {
        const chunks = read(
            body('  "a": 1 // uno'),
            body('  "a": 1, // uno', '  "b": 2 // dos'),
            body('  "a": 1, // uno', '  "c": 3'),
        );

        expect(composeText(chunks, () => 'both')).toBe(
            body('  "a": 1, // uno', '  "b": 2, // dos', '  "c": 3'),
        );
    });
});

/** A list of items where each side adds a key of its own to every one. */
function everyItemClashes(filler: string): [string, string, string] {
    const text = (side: string): string => {
        const items = Array.from({ length: 100 }, (_, id) =>
            side === '' ? { id, z: 0 } : { id, [`${side}${String(id)}`]: 1, z: 0 },
        );

        return pretty({ filler, items });
    };

    return [text(''), text('a'), text('b')];
}

describe('the work of reading a long JSON with many clashes', () => {
    it('offers both in a hundred clashes of a body of tens of thousands of letters', () => {
        const chunks = offeringBoth(textChunks(...everyItemClashes('x'.repeat(50_000))) ?? []);

        expect(offers(chunks).filter(Boolean)).toHaveLength(100);
    });

    it('asks for the whole, and not for both, once checking would read too much', () => {
        const chunks = offeringBoth(textChunks(...everyItemClashes('x'.repeat(5_000_000))) ?? []);

        expect(offers(chunks)).toEqual([false]);
        expect(composeText(chunks, () => 'theirs')).toContain('"b99": 1');
    });
});

describe('a text that stops being JSON', () => {
    it('is read as text when either side already was not', () => {
        const [base, ours, theirs] = ['{\n  "a": 1\n}', '{\n  "a": [\n}', '{\n  "a": 2\n}'];
        const chunks = offeringBoth(textChunks(base, ours, theirs) ?? []);

        expect(composeText(chunks, () => 'both')).toBe('{\n  "a": [\n  "a": 2\n}');
    });

    it('asks for the whole when what joined by itself says a key twice', () => {
        const base = { a: 1, b: 2, c: 3, d: 4 };
        const ours = { x: 1, a: 1, b: 2, c: 3, d: 4 };
        const theirs = { a: 1, b: 2, c: 3, d: 4, x: 2 };
        const chunks = opened(base, ours, theirs);

        expect(offers(chunks)).toEqual([false]);
        expect(composeText(chunks, () => 'ours')).toBe(pretty(ours));
        expect(composeText(chunks, () => 'theirs')).toBe(pretty(theirs));
    });

    it('keeps the chunks that read with a side everywhere, and else takes the whole', () => {
        const chunks: TextChunk[] = [{ lines: ['['] }, { ours: ['1'], theirs: ['2'] }];
        const whole: TextChunk[] = [{ ours: ['[1]'], theirs: ['[2]'] }];

        expect(asJson([...chunks, { lines: [']'] }], whole)).toHaveLength(3);
        expect(asJson(chunks, whole)).toEqual([{ ...whole[0], json: { both: false } }]);
    });

    it('asks for the whole when two clashes break it only together', () => {
        const chunks: TextChunk[] = [
            { lines: ['{'] },
            { ours: ['"a": 1'], theirs: ['"x": 1'] },
            { lines: ['"m": 0'] },
            { ours: ['"x": 2'], theirs: ['"b": 2'] },
            { lines: ['}'] },
        ];
        const json = asJson(chunks, []);
        const [only, ...rest] = offeringBoth(json).filter((chunk) => 'ours' in chunk);

        expect(rest).toEqual([]);
        expect(only?.json).toEqual({ both: false });
    });
});

/** The same numbers on every run, so a case that fails is the same case tomorrow. */
function dice(seed: number): (faces: number) => number {
    let state = seed;

    return (faces) => {
        state = (state * 48_271) % 2_147_483_647;

        return state % faces;
    };
}

type Roll = (faces: number) => number;

const KEYS = ['a', 'b', 'c', 'x', 'y', 'z'];

function keyOf(roll: Roll): string {
    return KEYS[roll(KEYS.length)] ?? 'a';
}

function born(roll: Roll): unknown {
    const shapes = [roll(9), `s${String(roll(5))}`, { [keyOf(roll)]: roll(9), id: roll(5) }];

    return shapes[roll(shapes.length)];
}

function editedList(roll: Roll, list: readonly unknown[]): unknown[] {
    const kept = list.flatMap((each) => (roll(10) === 0 ? [] : [edited(roll, each)]));

    if (roll(3) === 0) {
        kept.splice(roll(kept.length + 1), 0, born(roll));
    }

    return kept;
}

function editedObject(roll: Roll, object: object): unknown {
    const entries = Object.entries(object).flatMap(([key, value]): [string, unknown][] =>
        roll(10) === 0 ? [] : [[key, edited(roll, value)]],
    );
    const added = keyOf(roll);

    if (roll(3) === 0 && !entries.some(([key]) => key === added)) {
        entries.splice(roll(entries.length + 1), 0, [added, born(roll)]);
    }

    return Object.fromEntries(entries);
}

function edited(roll: Roll, value: unknown): unknown {
    if (Array.isArray(value)) {
        return editedList(roll, value);
    }

    if (typeof value === 'object' && value !== null) {
        return editedObject(roll, value);
    }

    return roll(6) === 0 ? roll(9) : value;
}

const ROOTS: unknown[] = [
    { a: 1, b: { c: 2, d: [1, 2] }, e: [{ id: 1, n: 'uno' }, { id: 2 }], f: 'x' },
    [{ id: 1 }, { id: 2 }],
    { a: 1 },
];

/** A line without the comma after it: the one thing composing JSON may change. */
function bare(line: string): string {
    return line.replace(/,$/u, '');
}

function linesKept(chunks: readonly TextChunk[], picks: readonly Pick[]): string[] {
    let clash = 0;

    return chunks.flatMap((chunk) => {
        if ('lines' in chunk) {
            return chunk.lines;
        }

        const sides: Record<Pick, string[]> = {
            ours: chunk.ours,
            theirs: chunk.theirs,
            both: [...chunk.ours, ...chunk.theirs],
        };

        return sides[picks[clash++] ?? 'ours'];
    });
}

function anyPicks(chunks: readonly TextChunk[], roll: Roll): Pick[] {
    return offers(chunks).map((both) => {
        const offered: Pick[] = both ? ['ours', 'theirs', 'both', 'both'] : ['ours', 'theirs'];

        return offered[roll(offered.length)] ?? 'ours';
    });
}

function expectSound(seed: number): number {
    const roll = dice(seed * 13 + 7);
    const root = ROOTS[roll(ROOTS.length)];
    const chunks = opened(root, edited(roll, root), edited(roll, root));
    const picks = anyPicks(chunks, roll);
    const text = composeText(chunks, (clash) => picks[clash] ?? 'ours');
    const context = `seed ${String(seed)}`;

    expect(isCleanJson(text), context).toBe(true);
    expect(text.split('\n').map(bare), context).toEqual(linesKept(chunks, picks).map(bare));

    return picks.filter((pick) => pick === 'both').length;
}

describe('any JSON with any answers', () => {
    it('is JSON that says each key once, with every line kept and none made up', () => {
        let both = 0;

        for (let seed = 1; seed < 1500; seed += 1) {
            both += expectSound(seed);
        }

        expect(both).toBeGreaterThan(100);
    });
});
