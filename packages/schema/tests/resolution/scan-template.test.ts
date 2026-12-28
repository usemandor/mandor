import { describe, expect, it } from 'vitest';

import { scanTemplate } from '../../src/index.js';

describe('scanning a template', () => {
    it('returns a single literal when the text holds no placeholder', () => {
        expect(scanTemplate('wss://example.com/socket')).toEqual([
            { kind: 'literal', text: 'wss://example.com/socket' },
        ]);
    });

    it('returns an empty list for an empty text', () => {
        expect(scanTemplate('')).toEqual([]);
    });

    it('finds a placeholder between literal stretches', () => {
        expect(scanTemplate('wss://{{host}}/socket')).toEqual([
            { kind: 'literal', text: 'wss://' },
            { kind: 'variable', name: 'host', index: 6 },
            { kind: 'literal', text: '/socket' },
        ]);
    });

    /** The offset is where the interface underlines the occurrence. */
    it('reports the offset of every placeholder in the template', () => {
        expect(scanTemplate('{{a}} and {{b}}')).toEqual([
            { kind: 'variable', name: 'a', index: 0 },
            { kind: 'literal', text: ' and ' },
            { kind: 'variable', name: 'b', index: 10 },
        ]);
    });

    /** The escape is how the user writes a literal brace, same as Postman. */
    it('treats an escaped placeholder as the literal without the backslash', () => {
        expect(scanTemplate('Bearer \\{{token}}')).toEqual([
            { kind: 'literal', text: 'Bearer ' },
            { kind: 'literal', text: '{{token}}', escaped: true },
        ]);
    });

    /** The name is exact: whitespace inside the braces means it is not a placeholder. */
    it('leaves a placeholder with spaces inside the braces as literal text', () => {
        expect(scanTemplate('{{ host }}')).toEqual([{ kind: 'literal', text: '{{ host }}' }]);
    });

    /** An unclosed opening is the user still typing, not an error. */
    it('leaves an unclosed opening as literal text', () => {
        expect(scanTemplate('value {{host')).toEqual([{ kind: 'literal', text: 'value {{host' }]);
    });

    /** `$` is banned in declarations but is how text references a dynamic variable. */
    it('finds a dynamic variable reference', () => {
        expect(scanTemplate('id: {{$uuid}}')).toEqual([
            { kind: 'literal', text: 'id: ' },
            { kind: 'variable', name: '$uuid', index: 4 },
        ]);
    });
});

describe('backslashes before a placeholder', () => {
    /** JSON writes one backslash as two: a Windows path before a variable escapes nothing. */
    it.each([2, 4])('reads %i of them as text before a variable', (count) => {
        const slashes = '\\'.repeat(count);

        expect(scanTemplate(`C:${slashes}{{dir}}`)).toEqual([
            { kind: 'literal', text: `C:${slashes}` },
            { kind: 'variable', name: 'dir', index: 2 + count },
        ]);
    });

    it.each([1, 3, 5])('takes one of %i of them to escape the braces', (count) => {
        const kept = '\\'.repeat(count - 1);

        expect(scanTemplate(`${kept}\\{{dir}}`)).toEqual([
            ...(kept === '' ? [] : [{ kind: 'literal', text: kept }]),
            { kind: 'literal', text: '{{dir}}', escaped: true },
        ]);
    });
});
