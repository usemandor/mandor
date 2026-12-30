import { describe, expect, it } from 'vitest';

import { toldNames } from '../../src/request/told-names.js';
import { type ResolvedNames, unfilledNamesOf } from '../../src/request/unfilled-names.js';

function row(key: string, value: string) {
    return { key, value, enabled: true };
}

/** What a request resolved to: its url, its path rows and what nothing gave a value. */
function resolved(
    url: string,
    missing: [name: string, field: string][] = [],
    rows: [key: string, value: string][] = [],
): ResolvedNames {
    const values = rows.flatMap(([key, value], index): [string, string][] => [
        [`path:${String(index)}:key`, key],
        [`path:${String(index)}:value`, value],
    ]);

    return {
        request: { pathParams: rows.map(([key, value]) => row(key, value)) },
        values: Object.fromEntries<string>([['url', url], ...values]),
        missing: missing.map(([name, field]) => ({ name, field })),
        secretNames: ['token'],
    };
}

describe('what a request is left written with', () => {
    it('names nothing when every variable and every `:name` has a value', () => {
        expect(unfilledNamesOf(resolved('http://x/a/:id', [], [['id', '7']]))).toEqual({
            undefinedVariables: [],
            secrets: [],
        });
    });

    it('names once each the variables of the url, the query and a header', () => {
        const missing: [string, string][] = [
            ['host', 'url'],
            ['page', 'query:0:value'],
            ['trace', 'header:0:value'],
            ['host', 'body'],
        ];

        expect(unfilledNamesOf(resolved('{{host}}/a', missing)).undefinedVariables).toEqual([
            'host',
            'page',
            'trace',
        ]);
    });

    it('names the `:name` with no row or an empty one, and no port', () => {
        const unfilled = unfilledNamesOf(resolved('http://x:8080/:a,:b/:c', [], [['b', '']]));

        expect(unfilled.undefinedVariables).toEqual([':a', ':b', ':c']);
    });

    it('names what a path row lacks only when the url names that row', () => {
        const missing: [string, string][] = [
            ['one', 'path:0:value'],
            ['two', 'path:1:value'],
        ];
        const rows: [string, string][] = [
            ['id', '{{one}}'],
            ['gone', '{{two}}'],
        ];

        expect(unfilledNamesOf(resolved('http://x/:id', missing, rows)).undefinedVariables).toEqual(
            ['one'],
        );
    });

    it('keeps a secret with no value apart, as a secret', () => {
        const unfilled = unfilledNamesOf(resolved('http://x', [['token', 'header:0:value']]));

        expect(unfilled).toEqual({ undefinedVariables: [], secrets: ['token'] });
    });

    it('says which secret with no value the workspace does not declare', () => {
        const names = resolved('http://x', [['token', 'header:0:value']]);

        expect(unfilledNamesOf({ ...names, declaredNames: [] }).undeclared).toEqual(['token']);
        expect(unfilledNamesOf({ ...names, declaredNames: ['token'] }).undeclared).toBeUndefined();
    });
});

describe('what an answer tells of those names', () => {
    it('has no key when there is nothing to say', () => {
        expect(toldNames([], { undefinedVariables: [], secrets: [] })).toEqual({});
        expect(toldNames([])).toEqual({});
    });

    it('joins the secrets a moved destination got none of with those without a value', () => {
        expect(
            toldNames(['key'], { undefinedVariables: ['a'], secrets: ['key', 'token'] }),
        ).toEqual({
            secretsWithheld: ['key', 'token'],
            withheldCauses: { key: 'no-value', token: 'no-value' },
            undefinedVariables: ['a'],
        });
    });
});
