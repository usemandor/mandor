import { describe, expect, it } from 'vitest';

import { withExamplesOfKept, writtenAfterHead } from '../../src/workspace/written-after-head.js';

const VALUES: Record<string, string> = { a: 'AA', version: 'v2', base: 'http://x' };

function write(text: string): string {
    return text.replace(/\{\{(\w+)\}\}/g, (all, name: string) => VALUES[name] ?? all);
}

const ROWS = [
    { key: 'a', value: '', enabled: true },
    { key: 'b', value: '7', enabled: true },
    { key: 'none', value: '', enabled: true },
];

describe('the address of a request written with values', () => {
    it('keeps a `{{name}}` of the path that has a row, and writes the others', () => {
        const told: string[] = [];
        const after = writtenAfterHead(
            '{{base}}/{{version}}/m/{{a}},{{b}}?q={{a}}#{{a}}',
            write,
            (head) => {
                told.push(head);

                return head;
            },
            ROWS,
        );

        expect(after.url).toBe('{{base}}/v2/m/{{a}},{{b}}?q=AA#AA');
        expect([...after.kept]).toEqual(['a', 'b']);
        expect(told).toEqual(['{{base}}']);
    });

    it('says the value of the variable as the example of a row that holds none', () => {
        const kept = new Set(['a', 'b', 'none']);

        expect(withExamplesOfKept(ROWS, kept, write)).toEqual([
            { key: 'a', value: 'AA', enabled: true },
            { key: 'b', value: '7', enabled: true },
            { key: 'none', value: '', enabled: true },
        ]);
    });
});
