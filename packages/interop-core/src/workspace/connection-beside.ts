import type { Connection, Environment, Variable } from '@mandor/schema';

import { type BesideSettings, settingsBesideOf } from './connection-beside-settings.js';
import { tellableValueOf, variableNamesIn } from './templated-url.js';

/**
 * Where a server of a document says what the connection it came from was, as it was written. The
 * parts of a server hold one value of each variable and nothing of how the connection dials; this
 * says both, so the connection comes back whole and the values go to their environments.
 */
export const CONNECTION_BESIDE = 'x-mandor-connection';

export type ConnectionBeside = BesideSettings & {
    name: string;
    url: string;
    /** The environment the values of this server come from. */
    environment?: string | undefined;
    /** That environment is the connection's own, not one of those that answer for it. */
    ownEnvironment?: boolean | undefined;
    /** The value of each variable of the url, `null` for a secret: its name and no more. */
    variables?: Record<string, string | null> | undefined;
};

/** The environment one server of a connection takes its values from, and whether it is its own. */
export type ServerPlacement = { environment: Environment | undefined; isOwn: boolean };

/**
 * The servers a connection stands for: with an environment of its own, that one; with none, one
 * for each environment that gives its address a value, the default of the workspace first, and
 * one with no environment when none does.
 */
export function placementsOf(
    { environmentId, url }: Connection,
    environments: readonly Environment[],
    defaultEnvironment: string | undefined,
): ServerPlacement[] {
    if (environmentId !== null) {
        const own = environments.find(({ id }) => id === environmentId);

        return [{ environment: own, isOwn: true }];
    }

    const names = variableNamesIn(url);
    const answering = [...environments]
        .sort((one, other) => rankOf(one, defaultEnvironment) - rankOf(other, defaultEnvironment))
        .filter(({ variables }) => names.some((name) => tellsValue(name, variables)));

    return answering.length === 0
        ? [{ environment: undefined, isOwn: false }]
        : answering.map((environment) => ({ environment, isOwn: false }));
}

/** What goes beside the server, and no key when its parts already say the whole connection. */
export function besideExtrasOf(
    connection: Connection,
    { environment, isOwn }: ServerPlacement,
    variables: readonly Variable[],
): Record<string, unknown> {
    const names = variableNamesIn(connection.url);
    const settings = settingsBesideOf(connection);

    if (names.length === 0 && environment === undefined && Object.keys(settings).length === 0) {
        return {};
    }

    const beside: ConnectionBeside = {
        name: connection.name,
        url: connection.url,
        ...(environment === undefined ? {} : { environment: environment.name }),
        ...(isOwn && environment !== undefined ? { ownEnvironment: true } : {}),
        variables: Object.fromEntries(names.flatMap((name) => saidOf(name, variables))),
        ...settings,
    };

    return { [CONNECTION_BESIDE]: beside };
}

function rankOf({ id }: Environment, defaultEnvironment: string | undefined): number {
    return id === defaultEnvironment ? 0 : 1;
}

function tellsValue(name: string, variables: readonly Variable[]): boolean {
    return (tellableValueOf(name, variables) ?? '') !== '';
}

/** A variable nobody defines says nothing; a secret says its name. */
function saidOf(name: string, variables: readonly Variable[]): [string, string | null][] {
    const isDefined = variables.some((each) => each.enabled && each.name === name);

    return isDefined ? [[name, tellableValueOf(name, variables) ?? null]] : [];
}
