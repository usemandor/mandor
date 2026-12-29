import { describe, expect, it } from 'vitest';

import { fontRows, type FontRow } from '../../src/lib/font-rows.js';

const LABELS = { own: "Mandor's font", fixed: 'Fixed width', others: 'Other fonts' };

function rowsOf(input: {
    chosen?: string;
    families?: readonly string[];
    fixed?: readonly string[];
    measuring?: boolean;
    query?: string;
}): string[] {
    return fontRows({
        chosen: input.chosen ?? '',
        families: input.families ?? ['Arial', 'Consolas', 'Wingdings'],
        fixed: new Set(input.fixed ?? []),
        labels: LABELS,
        measuring: input.measuring ?? false,
        query: input.query ?? '',
        symbol: (family) => family === 'Wingdings',
    }).map(described);
}

function described(row: FontRow): string {
    return row.kind === 'heading' ? `# ${row.label}` : row.label;
}

describe('the lines of the list of fonts', () => {
    it('keeps one list, the font of the product first', () => {
        expect(rowsOf({})).toEqual(["Mandor's font", 'Arial', 'Consolas', 'Wingdings']);
    });

    it('puts the families of fixed width first, under their title', () => {
        expect(rowsOf({ fixed: ['Consolas'] })).toEqual([
            "Mandor's font",
            '# Fixed width',
            'Consolas',
            '# Other fonts',
            'Arial',
            'Wingdings',
        ]);
    });

    it('draws only the group of fixed width while the widths are measured', () => {
        expect(rowsOf({ measuring: true })).toEqual(["Mandor's font"]);
        expect(rowsOf({ fixed: ['Consolas'], measuring: true })).toEqual([
            "Mandor's font",
            '# Fixed width',
            'Consolas',
        ]);
    });

    it('narrows by what is written, leaving out the titles of empty groups', () => {
        expect(rowsOf({ fixed: ['Consolas'], query: ' ARI ' })).toEqual(['# Other fonts', 'Arial']);
        expect(rowsOf({ query: 'zzz' })).toEqual([]);
    });

    it('keeps a font the machine lacks in sight, right after the one of the product', () => {
        expect(rowsOf({ chosen: 'Fira Code, Consolas' }).slice(0, 2)).toEqual([
            "Mandor's font",
            'Fira Code, Consolas',
        ]);
        expect(rowsOf({ chosen: 'Arial' })).toHaveLength(4);
    });

    it('names a font of signs in the font of the window, and the rest in their own', () => {
        const faces = fontRows({
            chosen: '',
            families: ['Arial', 'Wingdings'],
            fixed: new Set(),
            labels: LABELS,
            measuring: false,
            query: '',
            symbol: (family) => family === 'Wingdings',
        }).map((row) => (row.kind === 'option' ? row.face : null));

        expect(faces).toEqual([undefined, 'Arial', undefined]);
    });
});
