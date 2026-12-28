import { describe, expect, it } from 'vitest';

import { readParts } from '../../src/parts/read-parts.js';
import { requestText } from '../fixtures/request-text.js';

const REQUEST = 'workspaces/w/collections/c/login.yaml';
const ENVIRONMENT = 'workspaces/w/environments/qa.yaml';

function textsOf(path: string, text: string | null, name: string): string[] {
    const part = readParts(path, text).find((each) => each.name === name);

    return (part?.lines ?? []).map((line) => line.text);
}

describe('reading a file by parts', () => {
    it('joins the method and the url in one line', () => {
        expect(textsOf(REQUEST, requestText(), 'url')).toEqual(['POST {{host}}/login']);
        expect(readParts(REQUEST, requestText()).map((part) => part.name)).toEqual([
            'name',
            'url',
            'headers',
            'body',
        ]);
    });

    it('reads a header as key and value, a switched off one as commented out', () => {
        const text = 'headers:\n  - key: A\n    value: "1"\n    enabled: false\n';

        expect(textsOf(REQUEST, text, 'headers')).toEqual(['# A: 1']);
    });

    it('reads a param with an equals sign, with what else its row says under it', () => {
        const text = 'query:\n  - key: page\n    value: "2"\n    description: which one\n';

        expect(textsOf(REQUEST, text, 'query')).toEqual(['page=2', '  description: which one']);
    });

    it('shows the text of a body under its type, without a key of its own', () => {
        expect(textsOf(REQUEST, requestText(), 'body').slice(0, 3)).toEqual([
            'type: json',
            '{',
            '  "user": "a",',
        ]);
    });

    it('reads a body without text by its entries', () => {
        const text = 'body:\n  type: urlencoded\n  fields:\n    - key: a\n      value: b\n';

        expect(textsOf(REQUEST, text, 'body')).toEqual(['type: urlencoded', 'fields:', '  a=b']);
    });

    it('nests maps, lists and texts of several lines under their key', () => {
        const text = [
            'scripts:',
            '  pre: |',
            '    one()',
            '    two()',
            'order:',
            '  - a',
            '  - name: x',
            '    status: "200"',
            'settings:',
            '  timeoutMs: 5',
            '  proxy: null',
            '',
        ].join('\n');

        expect(textsOf(REQUEST, text, 'scripts')).toEqual(['pre:', '  one()', '  two()']);
        expect(textsOf(REQUEST, text, 'order')).toEqual(['- a', '- name: x', '  status: 200']);
        expect(textsOf(REQUEST, text, 'settings')).toEqual(['timeoutMs: 5', 'proxy:']);
    });

    it('keeps the value of a secret variable out, however the file holds it', () => {
        const text = 'variables:\n  - name: token\n    value: hidden\n    secret: true\n';
        const [part] = readParts(ENVIRONMENT, text);

        expect(part?.lines).toEqual([{ text: 'token', secret: true }]);
        expect(JSON.stringify(readParts(ENVIRONMENT, text))).not.toContain('hidden');
    });

    it('reads a doc as its own lines', () => {
        expect(textsOf('workspaces/w/docs/a.md', '# A\n\nb\n', 'content')).toEqual([
            '# A',
            '',
            'b',
        ]);
    });

    it('shows a file that does not read by parts as it is written', () => {
        expect(textsOf(REQUEST, 'a: [', 'content')).toEqual(['a: [']);
        expect(textsOf(REQUEST, 'just a text', 'content')).toEqual(['just a text']);
        expect(textsOf('workspaces/w/graphql-schemas/s.graphql', 'type Q', 'content')).toEqual([
            'type Q',
        ]);
    });

    it('shows nothing of a broken file that marks a secret', () => {
        const text = 'variables:\n  - {name: t, value: hidden, secret: true\n';

        expect(readParts(ENVIRONMENT, text)).toEqual([
            { name: 'content', lines: [{ text: '', secret: true }] },
        ]);
    });

    it('shows a file whose aliases unfold without end as it is written', () => {
        const levels = Array.from(
            { length: 9 },
            (_, at) => `l${String(at + 1)}: &l${String(at + 1)} [${`*l${String(at)}, `.repeat(9)}]`,
        );
        const text = ['l0: &l0 [a, a, a, a, a, a, a, a, a]', ...levels, ''].join('\n');

        expect(readParts(REQUEST, text).map((part) => part.name)).toEqual(['content']);
    });

    it('has no parts for a file that is not there', () => {
        expect(readParts(REQUEST, null)).toEqual([]);
    });
});
