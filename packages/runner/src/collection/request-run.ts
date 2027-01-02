import { memoryCookieJars } from '../cookies/memory-cookie-jars.js';
import type { EnvironmentPlace } from '../environment/environment-scope.js';
import type { NetworkFor } from '../network/network-for.js';
import { responsesInFlight } from '../request/responses-in-flight.js';
import type { SendItemDeps } from '../request/send-item.js';
import type { ScriptVariables } from '../script/script-variables.js';
import type { RequestRun } from './run-request.js';

/** What the sends of a run take of whoever runs: scripts, network, transport, tokens and log. */
export type RunSendDeps = Pick<
    SendItemDeps,
    'scripts' | 'logger' | 'networkFor' | 'transport' | 'oauth' | 'warn' | 'afterSend' | 'live'
>;

/** What the sends of a run read of what it was asked. */
type RunSettings = {
    workspaceId: string;
    environmentId: string | null;
    variables?: Readonly<Record<string, string>> | undefined;
    skipScripts?: boolean | undefined;
    insecure?: boolean | undefined;
    strict?: boolean | undefined;
    contract?: boolean | undefined;
};

type RunParts = Pick<RequestRun, 'signal' | 'told'> & {
    variables: ScriptVariables;
    bodies: string;
};

/**
 * The network of the machine trusting any certificate: a run told `insecure` dials so whatever it
 * sends, its requests, the tokens they ask for and the sends of its scripts.
 */
function insecureOf(networkFor: NetworkFor): NetworkFor {
    return async (url) => ({ ...(await networkFor(url)), insecure: true });
}

/** The sends of one run: its values, its jars, its scripts in flight and its own store of bodies. */
export function requestRun(
    deps: RunSendDeps,
    place: EnvironmentPlace,
    input: RunSettings,
    { told, variables, bodies, signal }: RunParts,
): RequestRun {
    return {
        deps: {
            ...deps,
            networkFor: input.insecure === true ? insecureOf(deps.networkFor) : deps.networkFor,
            scriptVariables: variables,
            inFlight: responsesInFlight(),
            cookieJars: memoryCookieJars(),
            bodiesRoot: bodies,
            tell: (output) => {
                told.set(output.sendId, [...(told.get(output.sendId) ?? []), output]);
            },
        },
        place: { ...place, asked: input.variables },
        workspaceId: input.workspaceId,
        environmentId: input.environmentId,
        skipScripts: input.skipScripts === true,
        strict: input.strict === true,
        contract: input.contract === true,
        told,
        signal,
    };
}
