/**
 * Who sends a saved message, as this app says it: the client, or the server. Kept beside the
 * fields of the message and in none of its schemas, so a file that says nothing is the client's.
 */
export const MESSAGE_DIRECTIONS = ['outgoing', 'incoming'] as const;

export type MessageDirection = (typeof MESSAGE_DIRECTIONS)[number];

/** What a body says of who sends it; a word it does not know says nothing. */
export function directionOfBody(body: Record<string, unknown>): MessageDirection {
    const written = body['direction'];

    return MESSAGE_DIRECTIONS.find((direction) => direction === written) ?? 'outgoing';
}

/** What each side writes under `direction`: the client, nothing. */
const WRITTEN: Readonly<Record<MessageDirection, 'incoming' | undefined>> = {
    outgoing: undefined,
    incoming: 'incoming',
};

/**
 * The key a body is written with. It is there as `undefined` and not left out for the client, so
 * writing over a file takes away what that file said.
 */
export function directionBody(direction: MessageDirection = 'outgoing'): {
    direction: 'incoming' | undefined;
} {
    return { direction: WRITTEN[direction] };
}
