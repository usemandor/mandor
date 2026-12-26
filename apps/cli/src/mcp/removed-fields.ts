/**
 * What an edit leaves once the fields it sends as `null` are gone. A field not sent is not here
 * to begin with, so it keeps what the file holds; `null` is how an agent takes one away.
 */
export function withoutRemoved(fields: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null));
}
