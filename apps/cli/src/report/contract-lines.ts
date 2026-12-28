import { type CollectionRunStep, redactedText } from '@mandor/runner';

type Contract = NonNullable<CollectionRunStep['contract']>;

type Differences = {
    differences?: Contract['differences'] | undefined;
    more?: number | undefined;
};

function rest(more: number | undefined): string[] {
    return more === undefined ? [] : [`and ${String(more)} more`];
}

function differenceLines({ differences = [], more }: Differences, from: string): string[] {
    const told = differences.map(
        ({ field, expected, got }) => `${from}${field}: ${expected} (got ${got})`,
    );

    return [...told, ...rest(more).map((each) => `${from}${each}`)];
}

type Unchecked = {
    uncheckedPatterns?: Contract['uncheckedPatterns'] | undefined;
    uncheckedMore?: number | undefined;
};

/** A verdict that left patterns out is told with them: it is not a whole one. */
function uncheckedLines(
    { uncheckedPatterns = [], uncheckedMore }: Unchecked,
    from: string,
): string[] {
    const told = uncheckedPatterns.map(
        ({ field, pattern }) => `${from}not checked: ${field} against pattern ${pattern}`,
    );

    return [...told, ...rest(uncheckedMore).map((each) => `${from}${each}`)];
}

/** A body nobody judged is told with why, or it would read as one that keeps its schema. */
function notCheckedLines(note: string | undefined, from: string): string[] {
    return note === undefined ? [] : [`${from}not checked: ${note}`];
}

function listed(head: string, names: readonly string[] = [], more?: number): string[] {
    return names.length === 0 ? [] : [`${head}: ${[...names, ...rest(more)].join(', ')}`];
}

/** Why an answer was not judged; the note of another verdict only explains how it was read. */
function unjudgedNote({ result, note }: Contract): string | undefined {
    if (result !== 'unchecked') {
        return undefined;
    }

    return note;
}

/** Lines told of a response the request did not write say whose it is. */
function withSource({ example, from }: Contract, lines: string[]): string[] {
    if (from === undefined || lines.length === 0) {
        return lines;
    }

    return [`contract read against "${String(example)}" of "${from}"`, ...lines];
}

/**
 * What the contract of a request has to say, a line each, the same in the terminal and in the
 * reports: how the answer differs, what came and nobody wrote, and how the body that left breaks
 * its own schema. Nothing when there is nothing to say.
 */
export function contractLines({ contract }: CollectionRunStep): string[] {
    if (contract === undefined) {
        return [];
    }

    return withSource(contract, [
        ...differenceLines(contract, 'contract '),
        ...uncheckedLines(contract, 'contract '),
        ...notCheckedLines(unjudgedNote(contract), 'contract '),
        ...listed('not in the schema', contract.undocumentedFields, contract.undocumentedMore),
        ...listed('documented headers that did not come', contract.missingHeaders),
        ...differenceLines(contract.sentBody ?? {}, 'body sent '),
        ...uncheckedLines(contract.sentBody ?? {}, 'body sent '),
        ...notCheckedLines(contract.sentBody?.note, 'body sent '),
    ]).map(redactedText);
}

/** Whether a strict run failed this request for what its contract says, and for nothing else. */
export function failedByContract({ failure }: CollectionRunStep): boolean {
    return failure?.startsWith('contract') === true;
}
