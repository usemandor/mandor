/** One line of the list of fonts: a title over a group, or a font to pick. */
export type FontRow =
    | { kind: 'heading'; label: string }
    | { kind: 'option'; label: string; value: string; face: string | undefined };

/** A line that can be picked. */
export type FontOption = Extract<FontRow, { kind: 'option' }>;

export function isFontOption(row: FontRow): row is FontOption {
    return row.kind === 'option';
}

/** The words the list says of itself. */
type FontLabels = { own: string; fixed: string; others: string };

type FontRowsInput = {
    chosen: string;
    families: readonly string[];
    /** The families of fixed width, put first under their title; none keeps one list. */
    fixed: ReadonlySet<string>;
    labels: FontLabels;
    /** Whether widths are still being measured: the ones of no fixed width wait for the end. */
    measuring: boolean;
    query: string;
    /** Whether a family draws signs, and so is named in the font of the window. */
    symbol: (family: string) => boolean;
};

function fontOption(family: string, symbol: FontRowsInput['symbol']): FontRow {
    return {
        kind: 'option',
        label: family,
        value: family,
        face: symbol(family) ? undefined : family,
    };
}

/** A title and the families under it, or nothing when there are none. */
function group(label: string, families: readonly string[], symbol: FontRowsInput['symbol']) {
    if (families.length === 0) {
        return [];
    }

    return [
        { kind: 'heading' as const, label },
        ...families.map((family) => fontOption(family, symbol)),
    ];
}

/**
 * The families in one list, or the ones of fixed width first and the rest after them. While
 * widths are measured only the first group is drawn, so lines appear at the end and none moves.
 */
function listed({ families, fixed, labels, measuring, symbol }: FontRowsInput): FontRow[] {
    if (fixed.size === 0 && !measuring) {
        return families.map((family) => fontOption(family, symbol));
    }

    const first = families.filter((family) => fixed.has(family));
    const rest = measuring ? [] : families.filter((family) => !fixed.has(family));

    return [...group(labels.fixed, first, symbol), ...group(labels.others, rest, symbol)];
}

/**
 * The lines of the list of fonts, narrowed by what is written: the font of the product first,
 * then the one held when the machine lacks it, so it can be seen and kept, then the installed.
 */
export function fontRows(input: FontRowsInput): FontRow[] {
    const { chosen, families, labels, query, symbol } = input;
    const wanted = query.trim().toLocaleLowerCase();
    const written = (name: string) => name.toLocaleLowerCase().includes(wanted);
    const absent = chosen !== '' && !families.includes(chosen);
    const own: FontRow[] = [
        { kind: 'option', label: labels.own, value: '', face: undefined },
        ...(absent ? [fontOption(chosen, symbol)] : []),
    ];

    return [
        ...own.filter((row) => written(row.label)),
        ...listed({ ...input, families: families.filter(written) }),
    ];
}
