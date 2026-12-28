import { describe, expect, it } from 'vitest';

import { withoutCuts } from '../../src/schema-to-value/prune-cuts.js';

/** A schema that refuses the value at each of these paths while something is there. */
function refusing(...paths: string[]): (value: unknown) => string[] {
    return (value) => paths.filter((path) => holds(value, path.split('/').slice(1)));
}

function holds(value: unknown, keys: string[]): boolean {
    const [key, ...rest] = keys;

    if (key === undefined) {
        return true;
    }

    return typeof value === 'object' && value !== null && Object.hasOwn(value, key)
        ? holds(Reflect.get(value, key), rest)
        : false;
}

describe('what is taken out where a recursion was cut (prune-cuts)', () => {
    it('takes a refused null out of a list and out of an object', () => {
        const drawn = { list: [null], next: null, kept: 1 };

        expect(withoutCuts(drawn, refusing('/list/0', '/next'))).toEqual({ list: [], kept: 1 });
    });

    it('takes out what cannot stand without what was taken, and no more than that', () => {
        const drawn = { id: 'a', replies: [null] };
        const refusals = (value: unknown): string[] => [
            ...refusing('/replies/0')(value).filter(() => JSON.stringify(value).includes('null')),
            ...(JSON.stringify(value).includes('[]') ? ['/replies'] : []),
        ];

        expect(withoutCuts(drawn, refusals)).toEqual({ id: 'a' });
    });

    it('leaves the value as drawn when the schema refuses the whole without the cut', () => {
        const drawn = { next: null };
        const refusals = (value: unknown): string[] =>
            JSON.stringify(value) === '{"next":null}' ? ['/next'] : [''];

        expect(withoutCuts(drawn, refusals)).toBe(drawn);
    });

    it('leaves alone a refusal that points below a value that holds nothing', () => {
        const drawn = { id: 'a' };

        expect(withoutCuts(drawn, () => ['/id/name'])).toEqual(drawn);
    });

    it('takes the fillers of a required level out where the schema refers to itself', () => {
        const drawn = { next: { id: '', n: 0, of: {}, list: [] }, kept: 1 };
        const refusals = refusing('/next/id');

        expect(withoutCuts(drawn, refusals, true)).not.toHaveProperty('next.id');
        expect(withoutCuts(drawn, refusals)).toEqual(drawn);
    });

    it('leaves alone a refusal that is no cut', () => {
        const drawn = { id: 'a' };

        expect(withoutCuts(drawn, refusing('/id'))).toEqual(drawn);
    });
});

describe('what a recursion that was cut leaves in place (prune-cuts)', () => {
    it('takes a refused filler out, and keeps a refused value that is none', () => {
        const drawn = { next: null, of: {}, list: [], depth: 5 };
        const refusals = refusing('/next', '/of', '/list', '/depth');

        expect(withoutCuts(drawn, refusals, true)).toEqual({ depth: 5 });
    });
});
