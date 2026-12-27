import { NAME_BESIDE, operationIdOfRoute } from '@mandor/interop-core';

import { firstText } from './node-access.js';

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

/** What an operation that says no name of its own is called: no other one shares it. */
function routeName({ method, path }: Route): string {
    return `${method} ${path}`;
}

/** The names an operation says for its item, the best first. */
function candidatesOf(operation: Record<string, unknown>, where: Route): string[] {
    const id = operation['operationId'];

    return [operation['summary'], spellsRoute(id, where) ? undefined : id].flatMap(
        (candidate) => firstText(candidate) ?? [],
    );
}

/**
 * What an operation is called: the name written beside it, else its summary, else its id, else the
 * method and the path. A name already taken moves on to the next candidate, because the name is
 * what the request item is called and two of them would read as one. The name beside is the one
 * the person gave, and is taken as it is.
 */
export function operationName(
    operation: Record<string, unknown>,
    where: Route,
    taken: Set<string>,
): string {
    const name =
        firstText(operation[NAME_BESIDE]) ??
        candidatesOf(operation, where).find((candidate) => !taken.has(candidate)) ??
        routeName(where);

    taken.add(name);

    return name;
}

/** The name to write beside an operation: none when an import calls it so without being told. */
export function nameBeside(
    name: string,
    operation: Record<string, unknown>,
    where: Route,
): Record<string, string> {
    const [read = routeName(where)] = candidatesOf(operation, where);

    return name === read ? {} : { [NAME_BESIDE]: name };
}
