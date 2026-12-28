import { describe, expect, it } from 'vitest';

import type { Environment } from '@mandor/schema';

import { fieldSegments } from '../src/lib/field-segments.js';
import { windowScope } from '../src/lib/window-scope.js';

const ENVIRONMENT: Environment = {
    id: 'local',
    name: 'local',
    variables: [
        { name: 'baseUrl', value: 'http://localhost:81/', enabled: true, secret: false },
        { name: 'token', value: '', enabled: true, secret: true },
        { name: 'off', value: 'x', enabled: false, secret: false },
    ],
};

describe('the segments a variable field paints', () => {
    it('paints a declared variable as resolved and carries its name', () => {
        expect(fieldSegments('wss://{{baseUrl}}/ws', windowScope(ENVIRONMENT, [], []))).toEqual([
            { text: 'wss://', tone: undefined, name: undefined },
            { text: '{{baseUrl}}', tone: 'resolved', name: 'baseUrl' },
            { text: '/ws', tone: undefined, name: undefined },
        ]);
    });

    it('paints a declared but empty variable as empty', () => {
        expect(fieldSegments('{{token}}', windowScope(ENVIRONMENT, [], []))).toEqual([
            { text: '{{token}}', tone: 'empty', name: 'token' },
        ]);
    });

    it('paints an undeclared variable as missing', () => {
        expect(fieldSegments('{{nobody}}', windowScope(ENVIRONMENT, [], []))).toEqual([
            { text: '{{nobody}}', tone: 'missing', name: 'nobody' },
        ]);
    });

    /** A disabled declaration is no declaration: it answers nothing at send time either. */
    it('paints a disabled variable as missing', () => {
        expect(fieldSegments('{{off}}', windowScope(ENVIRONMENT, [], []))).toEqual([
            { text: '{{off}}', tone: 'missing', name: 'off' },
        ]);
    });

    it('paints the opening still being written as open', () => {
        expect(fieldSegments('wss://{{ba', windowScope(ENVIRONMENT, [], []))).toEqual([
            { text: 'wss://', tone: undefined, name: undefined },
            { text: '{{ba', tone: 'open', name: 'ba' },
        ]);
    });

    it('paints a dynamic reference as resolved', () => {
        expect(fieldSegments('{{$uuid}}', windowScope(ENVIRONMENT, [], []))).toEqual([
            { text: '{{$uuid}}', tone: 'resolved', name: '$uuid' },
        ]);
    });

    it('paints everything plain without an environment', () => {
        expect(fieldSegments('{{baseUrl}}', windowScope(undefined, [], []))).toEqual([
            { text: '{{baseUrl}}', tone: 'missing', name: 'baseUrl' },
        ]);
    });

    it('paints a name only the workspace declares as resolved', () => {
        const workspace = [{ name: 'p', value: '/ws', enabled: true, secret: false }];

        expect(fieldSegments('{{p}}', windowScope(ENVIRONMENT, workspace, []))).toEqual([
            { text: '{{p}}', tone: 'resolved', name: 'p' },
        ]);
    });

    it('paints a blank workspace variable as empty and ignores a switched-off one', () => {
        const workspace = [
            { name: 'blank', value: '', enabled: true, secret: false },
            { name: 'off', value: 'x', enabled: false, secret: false },
        ];

        expect(fieldSegments('{{blank}}{{off}}', windowScope(undefined, workspace, []))).toEqual([
            { text: '{{blank}}', tone: 'empty', name: 'blank' },
            { text: '{{off}}', tone: 'missing', name: 'off' },
        ]);
    });
});

describe('the path params a url field paints', () => {
    const URL = '{{baseUrl}}/a/:id/{kind}.json?x=/:no';
    const ROW = { enabled: true, key: 'id', value: '7' };
    const ROWS = [ROW, { enabled: false, key: 'kind', value: 'dog' }];

    it('paints each name in the tone its row earns it, among the variables of the url', () => {
        expect(fieldSegments(URL, windowScope(ENVIRONMENT, [], []), ROWS)).toEqual([
            { text: '{{baseUrl}}', tone: 'resolved', name: 'baseUrl' },
            { text: '/a/' },
            { text: ':id', tone: 'resolved', param: 'id' },
            { text: '/{kind}.json?x=/:no' },
        ]);
    });

    it.each([
        ['a row that is on, with a value', [ROW], '{{baseUrl}}', 'resolved'],
        ['a row that is on, with no value', [{ ...ROW, value: '' }], '{{token}}', 'empty'],
        ['a row switched off', [{ ...ROW, enabled: false }], '{{off}}', 'missing'],
        ['no row, as the table shows it', [], '{{token}}', 'empty'],
    ])('paints %s in the tone of a variable in the same state', (_state, rows, variable, tone) => {
        const scope = windowScope(ENVIRONMENT, [], []);
        const param = fieldSegments('/:id', scope, rows).at(-1);

        expect(param?.tone).toBe(tone);
        expect(fieldSegments(variable, scope)[0]?.tone).toBe(tone);
    });

    it('takes the first row of the name that is on, as a send does', () => {
        const rows = [
            { ...ROW, enabled: false },
            { ...ROW, value: '' },
        ];

        expect(fieldSegments('/:id', windowScope(ENVIRONMENT, [], []), rows).at(-1)?.tone).toBe(
            'empty',
        );
    });

    it('leaves them plain in a field that has no path', () => {
        expect(fieldSegments('/a/:id', windowScope(ENVIRONMENT, [], []))).toEqual([
            { text: '/a/:id' },
        ]);
    });
});
