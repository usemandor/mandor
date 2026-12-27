import { firstNameThat, NAME_BESIDE, operationIdOfRoute } from '@mandor/interop-core';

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

/** Whether an operation says the name of its item beside what the format has a word for. */
export function saysItsName(operation: Record<string, unknown>): boolean {
    return firstText(operation[NAME_BESIDE]) !== undefined;
}

/**
 * What tells an operation apart in the model: the name written beside it, else its summary, else
 * its id, else the method and the path. A name already taken moves on, to a number for the one
 * beside, which the item still takes as the person gave it, and to the next candidate for the
 * rest, whose item is called by this.
 */
export function operationName(
    operation: Record<string, unknown>,
    where: Route,
    taken: Set<string>,
): string {
    const said = firstText(operation[NAME_BESIDE]);
    const name =
        said === undefined
            ? (candidatesOf(operation, where).find((candidate) => !taken.has(candidate)) ??
              routeName(where))
            : firstNameThat(said, (candidate) => !taken.has(candidate));

    taken.add(name);

    return name;
}

/**
 * The name to write beside an operation: none when an import calls it so without being told. One
 * that several requests bear is written for each, or the import would tell all but one apart.
 */
export function nameBeside(
    { name, isShared }: { name: string; isShared: boolean },
    operation: Record<string, unknown>,
    where: Route,
): Record<string, string> {
    const [read = routeName(where)] = candidatesOf(operation, where);

    return !isShared && name === read ? {} : { [NAME_BESIDE]: name };
}
