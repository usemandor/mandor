import { operationIdOfRoute, type InteropOperation } from '@mandor/interop-core';

/** The first of `base`, `base2`, `base3`... that no operation has. */
function freeName(base: string, isTaken: (name: string) => boolean): string {
    let name = base;

    for (let next = 2; isTaken(name); next += 1) {
        name = `${base}${String(next)}`;
    }

    return name;
}

/**
 * Gives each operation the `operationId` it is written with, one of each in the document: its own
 * where no operation written before took it, else one its route spells.
 */
export function operationIds(operations: readonly InteropOperation[]) {
    const own = new Set(operations.map(({ extras }) => extras['operationId']));
    const taken = new Set<unknown>();

    return function idOf(extras: Record<string, unknown>, method: string, path: string): unknown {
        const written = extras['operationId'];
        const id =
            written !== undefined && !taken.has(written)
                ? written
                : freeName(
                      operationIdOfRoute(method, path),
                      (name) => own.has(name) || taken.has(name),
                  );

        taken.add(id);

        return id;
    };
}
