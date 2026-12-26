import * as fc from 'fast-check';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';

import { splitDescription } from '../../../src/renderer/sheet/lib/split-description.js';

/** Lines that open a block, that only look like they do, and that are plain text. */
const LINES = [
    ...['hola', 'uno dos', '', '  dos', 'fin  ', '#sin', '-sin', '+1 persona', '2024. fue'],
    ...['**negrita** x', '***fuerte***', '<https://x.y>', '<b>x</b>', '![i](u)', '    x'],
    ...['# t', '---', '===', '* * *', '> q', '- a', '- ', '1. b', '2. b', '1) z', '```', '~~~'],
    ...['| a | b |', '|---|---|', '| a |', 'a | b', '--|--', '<div>', '<!-- c -->'],
    ...['2.', '001. x', '|', ':-:', '|---|', '</pre>', '<pre>', '<?x'],
];

const markdownArbitrary = fc
    .array(fc.constantFrom(...LINES), { maxLength: 5, minLength: 1 })
    .map((lines) => lines.join('\n'));

const parser = unified().use(remarkParse).use(remarkGfm);

/** What a text is made of, without where each part of it stands. */
function blocksOf(markdown: string): unknown[] {
    const { children } = parser.parse(markdown);

    // An address paints nothing, and the lead takes a copy of the ones it may need.
    const painted = children.filter((child) => child.type !== 'definition');

    return JSON.parse(
        JSON.stringify(painted, (key, value: unknown) => (key === 'position' ? undefined : value)),
    ) as unknown[];
}

describe('the cut between the lead of a description and its rest', () => {
    it('stands where the parser of Markdown ends a block', async () => {
        await fc.assert(
            fc.property(markdownArbitrary, (markdown) => {
                const { lead, rest } = splitDescription(markdown);
                // What is cut up is the description without the blank lines around it.
                const whole = markdown.replace(/^(\s*\n)+/, '').trimEnd();

                // With no lead the rest is all of it, and nothing was cut apart.
                fc.pre(lead !== '');

                expect(blocksOf(lead)).toMatchObject([{ type: 'paragraph' }]);
                expect([...blocksOf(lead), ...blocksOf(rest)]).toEqual(blocksOf(whole));
            }),
            { numRuns: 3000, seed: 11 },
        );
    });
});
