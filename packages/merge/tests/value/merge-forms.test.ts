import { describe, expect, it } from 'vitest';

import type { Decision, MergeConflict } from '../../src/value/merge-conflict.js';
import { mergeNode, mergeValues } from '../../src/value/merge-values.js';

/** One of every form of `auth`: they share field names, so a mix of two still looks like data. */
const AUTHS = [
    { inherit: true },
    { type: 'none' },
    { type: 'basic', username: 'ana', password: 'a' },
    { type: 'bearer', token: 't' },
    { type: 'apikey', name: 'x-key', value: 'v', in: 'header' },
    { type: 'digest', username: 'bea', password: 'b' },
    { type: 'awsv4', accessKeyId: 'k', secretAccessKey: 's', region: 'eu' },
    {
        type: 'oauth2-client-credentials',
        tokenUrl: 'https://a.test/token',
        clientId: 'c',
        clientSecret: 'x',
        clientAuth: 'body',
    },
    {
        type: 'oauth2-code-pkce',
        authorizationUrl: 'https://a.test/authorize',
        tokenUrl: 'https://a.test/token',
        clientId: 'd',
    },
];

const BODIES = [
    { type: 'none' },
    { type: 'json', content: '{}' },
    { type: 'text', content: 'hello' },
    { type: 'xml', content: '<a/>' },
    { type: 'urlencoded', fields: [{ name: 'a', value: '1' }] },
    { type: 'form', fields: [{ name: 'a', kind: 'text', value: '2' }] },
    { type: 'binary', file: 'photo.png' },
];

type Three<Form> = { base: Form; ours: Form; theirs: Form };

function everyThree<Form>(forms: readonly Form[]): Three<Form>[] {
    return forms.flatMap((base) =>
        forms.flatMap((ours) => forms.map((theirs) => ({ base, ours, theirs }))),
    );
}

function picked(sides: Three<unknown>, key: string, pick: 'ours' | 'theirs'): unknown {
    const decide = (): Decision => ({ pick });
    const merged = mergeNode({
        base: { [key]: sides.base },
        ours: { [key]: sides.ours },
        theirs: { [key]: sides.theirs },
        path: [],
        decide,
    });

    return merged.value;
}

function shapesOf(conflicts: MergeConflict[]): string[] {
    return conflicts.map((conflict) => `${conflict.shape} ${conflict.id}`);
}

/** What a case did wrong, or nothing: one list at the end says every bad case at once. */
function faultOf(sides: Three<unknown>, key: string): string | undefined {
    const merged = mergeValues(
        { [key]: sides.base },
        { [key]: sides.ours },
        { [key]: sides.theirs },
    );
    const whole = [sides.ours, sides.theirs].map((side) => JSON.stringify({ [key]: side }));
    const asked = shapesOf(merged.conflicts).join();

    if (!whole.includes(JSON.stringify(merged.value))) {
        return `mixed ${JSON.stringify(merged.value)}`;
    }

    if (asked !== '' && asked !== `value ${key}`) {
        return `asked ${asked}`;
    }

    return undefined;
}

function choiceFaultOf(sides: Three<unknown>, key: string): string | undefined {
    const wrong = (['ours', 'theirs'] as const).filter(
        (pick) =>
            JSON.stringify(picked(sides, key, pick)) !== JSON.stringify({ [key]: sides[pick] }),
    );
    const asked = mergeValues(
        { [key]: sides.base },
        { [key]: sides.ours },
        { [key]: sides.theirs },
    );

    return asked.conflicts.length === 0 || wrong.length === 0
        ? undefined
        : `picking ${wrong.join()} of ${JSON.stringify(sides)}`;
}

describe('merging a value that has forms', () => {
    it.each([
        ['auth', AUTHS],
        ['body', BODIES],
    ])('gives one whole side or one question for any three forms of %s', (key, forms) => {
        const faults = everyThree<unknown>(forms).map((sides) => faultOf(sides, key));

        expect(faults.filter((fault) => fault !== undefined)).toEqual([]);
    });

    it.each([
        ['auth', AUTHS],
        ['body', BODIES],
    ])('gives exactly the side picked for any question about %s', (key, forms) => {
        const faults = everyThree<unknown>(forms).map((sides) => choiceFaultOf(sides, key));

        expect(faults.filter((fault) => fault !== undefined)).toEqual([]);
    });

    it('still merges field by field while both sides keep the form', () => {
        const base = { auth: { type: 'basic', username: 'ana', password: 'a' } };
        const ours = { auth: { type: 'basic', username: 'bea', password: 'a' } };
        const theirs = { auth: { type: 'basic', username: 'ana', password: 'b' } };

        expect(mergeValues(base, ours, theirs)).toEqual({
            value: { auth: { type: 'basic', username: 'bea', password: 'b' } },
            conflicts: [],
        });
    });

    /** A row is one question at most already: its own `type` is one more field of it. */
    it('merges a row field by field, whatever each side did to its type', () => {
        const row = { name: 'n', type: 'string', description: '' };
        const merged = mergeValues([row], [{ ...row, type: 'number' }], [{ ...row, value: '1' }]);

        expect(merged).toEqual({
            value: [{ name: 'n', type: 'number', description: '', value: '1' }],
            conflicts: [],
        });
    });

    it('asks about the row when the sides leave a value inside it in two forms', () => {
        const row = (auth: object) => ({ name: 'ok', request: { auth } });
        const merged = mergeValues(
            [row({ type: 'basic', username: 'a', password: 'p' })],
            [row({ type: 'digest', username: 'a', password: 'p' })],
            [row({ type: 'basic', username: 'b', password: 'p' })],
        );

        expect(shapesOf(merged.conflicts)).toEqual(['row ok#0']);
        expect(merged.value).toEqual([row({ type: 'digest', username: 'a', password: 'p' })]);
    });
});
