/** Past this size a frame is not parsed, to be named or judged. */
const PARSE_LIMIT = 64 * 1024;

/** A payload that may be read: a JSON object small enough to parse while frames keep coming. */
export function isParsablePayload(data: string): boolean {
    return data.length <= PARSE_LIMIT && data.startsWith('{');
}

/**
 * The event a frame names, read off the payload itself: a peer that answers a `DeviceLogin`
 * writes the name back inside the JSON it returns. Answers nothing for a frame that carries no
 * event, that is not a json object, or that is too large to be worth parsing.
 */
export function eventNameOf(data: string): string | null {
    if (!isParsablePayload(data)) {
        return null;
    }

    try {
        const parsed: unknown = JSON.parse(data);

        if (typeof parsed !== 'object' || parsed === null || !('event' in parsed)) {
            return null;
        }

        const { event } = parsed;

        return typeof event === 'string' && event !== '' ? event : null;
    } catch {
        return null;
    }
}
