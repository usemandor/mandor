import { describe, expect, it } from 'vitest';

import { Unanswered, heldMerge } from '../../src/clash/held-values.js';

const ITEM = 'workspaces/w/collections/c/login.yaml';

function file(value: string): string {
    return `name: Login\nmethod: ${value}\nurl: /login\n`;
}

describe('the merge of the values of a file with its questions left open (held-values)', () => {
    it('leaves a gap where there is a question, and keeps the rest merged', () => {
        const held = heldMerge({
            path: ITEM,
            base: file('GET'),
            ours: file('PUT'),
            theirs: file('POST'),
        });
        const template = held?.template as Record<string, unknown>;

        expect(template['method']).toBeInstanceOf(Unanswered);
        expect(template['url']).toBe('/login');
        expect(held?.current['method']).toBe('PUT');
    });

    it('holds a file both sides added, with nothing before it', () => {
        const held = heldMerge({ path: ITEM, base: null, ours: file('PUT'), theirs: file('POST') });
        const template = held?.template as Record<string, unknown>;

        expect(template['method']).toBeInstanceOf(Unanswered);
        expect(template['url']).toBe('/login');
    });

    it('stands aside from a file one side does not have', () => {
        const base = file('GET');

        expect(heldMerge({ path: ITEM, base, ours: null, theirs: file('POST') })).toBeUndefined();
        expect(heldMerge({ path: ITEM, base, ours: file('PUT'), theirs: null })).toBeUndefined();
    });

    it('stands aside from a file with a side that does not read', () => {
        const input = { path: ITEM, base: 'a: [', ours: file('PUT'), theirs: file('POST') };

        expect(heldMerge(input)).toBeUndefined();
    });

    it('stands aside from a file whose values are shared through an alias', () => {
        const text = (value: string): string =>
            `name: &n Login\ndescription: *n\nmethod: ${value}\n`;

        expect(
            heldMerge({ path: ITEM, base: text('GET'), ours: text('PUT'), theirs: text('POST') }),
        ).toBeUndefined();
    });

    it('stands aside from a file that is not a map of values', () => {
        expect(heldMerge({ path: ITEM, base: 'a', ours: '- one', theirs: 'b' })).toBeUndefined();
    });
});
