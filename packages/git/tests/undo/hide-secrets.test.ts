import { describe, expect, it } from 'vitest';

import { secretNamesIn, withoutSecrets } from '../../src/undo/hide-secrets.js';

const TEXT = [
    'name: QA # kept',
    'variables:',
    '  - name: token',
    '    value: abc',
    '    secret: false',
    '  - name: url',
    '    value: https://a.test',
    '',
].join('\n');

describe('the secret values of a text of the history', () => {
    it('lists the variables marked secret', () => {
        expect(secretNamesIn(TEXT.replace('secret: false', 'secret: true'))).toEqual(['token']);
        expect(secretNamesIn('name: QA\n')).toEqual([]);
        expect(secretNamesIn('a: [')).toEqual([]);
    });

    it('empties the value of a name that is secret anywhere and keeps the rest', () => {
        const names = new Set(['token']);

        expect(withoutSecrets(TEXT, names, false)).toBe(TEXT.replace('value: abc', 'value: ""'));
        expect(withoutSecrets(TEXT, names, true)).toContain('secret: true');
    });

    it('leaves a secret that has no value as it is', () => {
        const bare = 'variables:\n  - name: token\n    secret: true\n';

        expect(withoutSecrets(bare, new Set(['token']), false)).toBe(bare);
    });

    it('reads past an entry left empty in the list', () => {
        const text = 'variables:\n  -\n  - name: token\n    value: abc\n    secret: true\n';

        expect(secretNamesIn(text)).toEqual(['token']);
        // Written again, the empty entry keeps the space the writer gives it.
        expect(withoutSecrets(text, new Set(['token']), true)).toBe(
            'variables:\n  - \n  - name: token\n    value: ""\n    secret: true\n',
        );
    });

    it('answers the same text when there is nothing to take out', () => {
        expect(withoutSecrets(TEXT, new Set(), true)).toBe(TEXT);
        expect(withoutSecrets('name: QA\n', new Set(['token']), true)).toBe('name: QA\n');
    });

    it('answers nothing for a text it cannot read that marks a secret', () => {
        expect(withoutSecrets('secret: true\na: [', new Set(), false)).toBeNull();
        expect(withoutSecrets('a: [', new Set(), false)).toBe('a: [');
    });
});
