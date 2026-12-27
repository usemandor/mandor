import { operationIdOfRoute } from '@mandor/interop-core';

import { firstText } from '../document/node-access.js';

type Route = { method: string; path: string };

/**
 * Whether an `operationId` only spells the route: the one the export writes for a request with
 * none, so it names nothing and is not saved.
 */
function spellsRoute(operationId: unknown, { method, path }: Route): boolean {
    return operationId === operationIdOfRoute(method, path);
}

/** The keys of an operation the import keeps loose, without an `operationId` that says nothing. */
export function looseKeysOf(keys: Record<string, unknown>, where: Route): Record<string, unknown> {
    const { operationId, ...rest } = keys;

    return spellsRoute(operationId, where) ? rest : keys;
}

/**
 * What an operation is called: its summary, else its id, else the method and the path, which no
 * other operation can share. A name already taken moves on to the next candidate, because the
 * name is what the request item is called and two of them would be one.
 */
export function operationName(
    operation: Record<string, unknown>,
    where: Route,
    taken: Set<string>,
): string {
    const id = operation['operationId'];
    const free = [operation['summary'], spellsRoute(id, where) ? undefined : id]
        .map((candidate) => firstText(candidate))
        .find((candidate) => candidate !== undefined && !taken.has(candidate));
    const name = free ?? `${where.method} ${where.path}`;

    taken.add(name);

    return name;
}
