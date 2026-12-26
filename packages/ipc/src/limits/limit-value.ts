import { LIMIT_PREFERENCES } from '@mandor/schema';
import { z } from 'zod';

type LimitKey = (typeof LIMIT_PREFERENCES)[number]['key'];

/** The largest value the settings offer for a limit. */
export function largestLimit(key: LimitKey): number {
    const offered = LIMIT_PREFERENCES.flatMap((definition) =>
        definition.key === key ? definition.values.map(Number) : [],
    );

    return Math.max(...offered);
}

/** A limit as main takes it: a whole number, at most the largest value the settings offer. */
export function limitValueSchema(key: LimitKey) {
    return z.number().int().positive().max(largestLimit(key));
}
