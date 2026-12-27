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

function listed(head: string, names: readonly string[] = [], more?: number): string[] {
    return names.length === 0 ? [] : [`${head}: ${[...names, ...rest(more)].join(', ')}`];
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

    return [
        ...differenceLines(contract, 'contract '),
        ...listed('not in the schema', contract.undocumentedFields, contract.undocumentedMore),
        ...listed('documented headers that did not come', contract.missingHeaders),
        ...differenceLines(contract.sentBody ?? {}, 'body sent '),
    ].map(redactedText);
}

/** Whether a strict run failed this request for what its contract says, and for nothing else. */
export function failedByContract({ failure }: CollectionRunStep): boolean {
    return failure === 'contract';
}
