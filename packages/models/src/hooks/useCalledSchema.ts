import { useMemo } from 'react';

import { type CalledSchema, useCalledSchemas } from './useCalledSchemas.js';

/**
 * A schema as whatever judges or generates by it reads it: with the models it calls by name in
 * the open workspace inside. A schema that calls none comes back as the very text it was. No
 * schema reads as the empty one.
 */
export function useCalledSchema(written: string | undefined): CalledSchema {
    const texts = useMemo(() => [written ?? ''], [written]);
    // One text in, one out.
    const [called] = useCalledSchemas(texts) as [CalledSchema];

    return called;
}
