/** Past this size a row does not parse a frame to name it: frames keep coming meanwhile. */
const NAME_LIMIT = 64 * 1024;

/** A payload that may name its event: a JSON object no larger than `limit`. */
export function isParsablePayload(data: string, limit = NAME_LIMIT): boolean {
    return data.length <= limit && data.startsWith('{');
}

/**
 * The event a frame names, read off the payload itself: a peer that answers a `DeviceLogin`
 * writes the name back inside the JSON it returns. Answers nothing for a frame that carries no
 * event, that is not a json object, or that is larger than `limit`.
 */
export function eventNameOf(data: string, limit = NAME_LIMIT): string | null {
    if (!isParsablePayload(data, limit)) {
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
