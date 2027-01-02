import type { InsomniaNode, InsomniaRequest } from './insomnia-tree.js';

/** The header that makes a request of Insomnia an event stream; it has no kind of its own. */
export const EVENT_STREAM_HEADER = { name: 'Accept', value: 'text/event-stream' } as const;

/** Whether this node is a request Insomnia listens to, and one an event stream can be: a GET. */
export function isEventStream(node: InsomniaNode): node is InsomniaRequest {
    return (
        node.kind === 'request' &&
        node.method.toUpperCase() === 'GET' &&
        node.headers.some(
            (header) =>
                !header.disabled &&
                header.name === EVENT_STREAM_HEADER.name &&
                header.value === EVENT_STREAM_HEADER.value,
        )
    );
}
