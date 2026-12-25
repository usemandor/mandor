import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { checkIconStandard } from '../tools/check-icon-standard.mjs';
import { measureIcon } from '../tools/measure-icon.mjs';

const provider = join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../node_modules/@vscode/codicons/src/icons',
);

const ROOT =
    'width="16" height="16" viewBox="0 0 16 16" ' +
    'xmlns="http://www.w3.org/2000/svg" fill="currentColor"';

function drawing(d: string, root = ROOT): string {
    return `<svg ${root}><path d="${d}"/></svg>`;
}

/** A level bar with rounded ends, its ink between `left` and `right`, from `top` down. */
function bar(top: number, { left = 1, right = 15, width = 1 } = {}): string {
    const radius = width / 2;
    const arc = `A${String(radius)} ${String(radius)} 0 0 1`;
    const [start, end] = [String(left + radius), String(right - radius)];
    const [upper, lower] = [String(top), String(top + width)];

    return `M${start} ${upper}H${end}${arc} ${end} ${lower}H${start}${arc} ${start} ${upper}Z`;
}

function checking(name: string, svg: string, ownWeight = false): () => void {
    return () => {
        checkIconStandard(name, svg, { ownWeight });
    };
}

describe('the drawing standard', () => {
    it('accepts a 1 px bar with rounded ends inside the margin', () => {
        expect(checking('bar', drawing(bar(7)))).not.toThrow();
    });

    it.each([
        ['the margin', bar(7, { left: 0 }), 'ink from x 0, the margin starts at 1'],
        ['the far margin', bar(7, { right: 15.5 }), 'ink to x 15.5, the margin ends at 15'],
        ['the centre', bar(2), 'ink centred at y 2.5, more than 0.5 from 8'],
        ['the pixel grid', bar(7.25), 'straight edge at y 7.25, off the whole pixel'],
        ['the round ends', 'M1 7H15V8H1Z', 'square stroke end at 1,7.5'],
        ['the stroke', bar(7, { width: 2 }), 'stroke 2 px wide, expected 1 ± 0.1'],
    ])('rejects what breaks %s, naming the icon and the number', (_rule, d, fault) => {
        expect(checking('broken', drawing(d))).toThrow(`broken: ${fault}`);
    });

    it('lets a 1 px stem sit on the axis of the canvas, and only there', () => {
        expect(checking('axis', drawing(bar(7.5)))).not.toThrow();
        expect(checking('aside', drawing(bar(8.5)))).toThrow(/edge at y 8.5/);
    });

    it.each([
        ['no size', ROOT.replace('width="16" ', ''), '<svg> without width="16"'],
        ['a class', `${ROOT} class="x"`, '<svg> with an extra class'],
    ])('rejects a file whose root has %s', (_case, root, fault) => {
        expect(checking('file', drawing(bar(7), root))).toThrow(fault);
    });

    it('rejects anything but bare paths inside the file', () => {
        const svg = `<svg ${ROOT}><g><path id="a" d="${bar(7)}"/></g></svg>`;

        expect(checking('file', svg)).toThrow(
            'file: <g> where only <path> goes\nfile: <path> with an extra id',
        );
    });

    it('holds a drawing with a weight of its own to the file, the margin and the centre', () => {
        const block = drawing('M2 2H14V14H2Z');
        const wide = drawing('M0 2H16V14H0Z');

        expect(checking('mark', block)).toThrow(/stroke .* px wide/);
        expect(checking('mark', block, true)).not.toThrow();
        expect(checking('mark', wide, true)).toThrow(/margin/);
    });

    it('measures a ring drawn with the even-odd rule as the stroke it shows', () => {
        const ring = { d: 'M1 1H15V15H1ZM2 2H14V14H2Z' };

        expect(measureIcon([ring]).strokeWidth).toBeGreaterThan(5);
        expect(measureIcon([{ ...ring, fillRule: 'evenodd' }]).strokeWidth).toBe(1);
    });

    it.each(['window', 'info', 'markdown', 'arrow-down', 'json'])(
        'finds nothing wrong with the Codicon %s, the standard it copies',
        async (name) => {
            const svg = await readFile(join(provider, `${name}.svg`), 'utf8');

            expect(checking(name, svg)).not.toThrow();
        },
    );
});

describe('reading path data', () => {
    it('follows relative commands and arc flags written without a space', () => {
        const paths = [{ d: 'M1.5 7h13a.5.5 0 010 1h-13a.5.5 0 010-1z' }];

        expect(measureIcon(paths).box.map((side) => Math.round(side * 100) / 100)).toEqual([
            1, 7, 15, 8,
        ]);
    });

    it('draws smooth and quadratic curves, mirroring the control before them', () => {
        const paths = [{ d: 'M2 8C2 4 6 4 6 8S10 12 10 8Q11 4 12 8T14 8' }];
        const [left, top, right, bottom] = measureIcon(paths).box;

        expect([left, right]).toEqual([2, 14]);
        expect(top).toBeCloseTo(5, 1);
        expect(bottom).toBeCloseTo(11, 1);
    });

    it('rejects data it cannot read instead of measuring part of it', () => {
        expect(() => measureIcon([{ d: 'M1 1L4' }])).toThrow(/cut short/);
        expect(() => measureIcon([{ d: '4 4' }])).toThrow(/does not start with a command/);
    });
});
