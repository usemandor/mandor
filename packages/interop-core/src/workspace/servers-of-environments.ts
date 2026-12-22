import type { Environment } from '@mandor/schema';

import type { InteropServer, InteropServerVariable } from '../ir/interop-document.js';
import { urlProtocolOf } from '../ir/url-protocol.js';

/**
 * The environments as the servers a document offers, read the other way of what an import
 * writes: the `baseUrl` of the environment is the address, its `{{var}}` the placeholders the
 * document names, and no other variable travels — the rest are the person's values, and the
 * document never carries them.
 */
export function serversOfEnvironments(environments: readonly Environment[]): InteropServer[] {
    const servers: InteropServer[] = [];
    const seen = new Map<string, number>();

    for (const environment of environments) {
        const address = serverAddressOf(environment);

        if (address === undefined) {
            continue;
        }

        servers.push({
            name: nameOf(environment, seen),
            url: address.replace(/\{\{([^{}]+)\}\}/gu, '{$1}'),
            protocol: urlProtocolOf(address),
            security: [],
            variables: variablesOf(address, environment),
            extras: {},
        });
    }

    return servers;
}

/** The address an environment says, with its placeholders; none when its `baseUrl` is missing, off or empty. */
export function serverAddressOf({ variables }: Environment): string | undefined {
    return variables.find(
        ({ enabled, name, value }) => name === 'baseUrl' && enabled && value !== '',
    )?.value;
}

function nameOf(environment: Environment, seen: Map<string, number>): string {
    const count = (seen.get(environment.name) ?? 0) + 1;

    seen.set(environment.name, count);

    return count === 1 ? environment.name : `${environment.name} (${String(count)})`;
}

/** One variable per placeholder of the url, in the order the url names them. */
function variablesOf(url: string, environment: Environment): Record<string, InteropServerVariable> {
    const variables: Record<string, InteropServerVariable> = {};

    for (const match of url.matchAll(/\{\{([^{}]+)\}\}/gu)) {
        const name = match[1] ?? '';
        const value = environment.variables.find(
            (variable) => variable.name === name && variable.enabled && !variable.secret,
        );

        variables[name] = { default: value?.value ?? '' };
    }

    return variables;
}
