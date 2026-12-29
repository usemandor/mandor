import { type Hoisted, type InteropSharedResponse, isRecord } from '@mandor/interop-core';

import { RESPONSE_COMPONENTS, responsesOf } from './document-responses.js';

/** The key a response nobody calls keeps its status under: a component has no status of its own. */
export const OWN_STATUS = 'x-mandor-status';

/** The shared responses of the document as the components an operation calls, by name. */
export function responseComponentsOf(
    shared: readonly InteropSharedResponse[],
    hoisted: Hoisted,
    givenNames: readonly string[] | undefined,
): Record<string, unknown> {
    return Object.fromEntries(
        shared.map((response) => {
            // Named after its status, as an answer nobody named: the component has the name.
            const answer = { ...response, name: response.status };
            const [written] = Object.values(responsesOf([answer], hoisted, givenNames) ?? {});

            return [response.name, written];
        }),
    );
}

/** The status of a component that says none: no key is written for it. */
export const USUAL_STATUS = '200';

/** Says the status of each component no operation calls, which nothing else would tell. */
export function withOwnStatus(
    components: Readonly<Record<string, unknown>>,
    shared: readonly InteropSharedResponse[],
    paths: unknown,
): Record<string, unknown> {
    const called = JSON.stringify(paths);
    const statuses = new Map(shared.map(({ name, status }) => [name, status]));

    return Object.fromEntries(
        Object.entries(components).map(([name, component]) => {
            const status = statuses.get(name) ?? USUAL_STATUS;
            const unsaid =
                called.includes(`"${RESPONSE_COMPONENTS}${name}"`) || status === USUAL_STATUS;

            return unsaid || !isRecord(component)
                ? [name, component]
                : [name, { ...component, [OWN_STATUS]: status }];
        }),
    );
}
