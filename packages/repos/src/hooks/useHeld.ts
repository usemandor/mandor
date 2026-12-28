import type { Result } from '@mandor/ipc';
import { fireAndForget } from '@mandor/shell';
import { useEffect, useEffectEvent, useState } from 'react';

/**
 * One answer of main, the one of `key`, held only while it is on screen: the next key lets the
 * last one go. Undefined while it is being read, null when it could not be.
 */
export function useHeld<T>(
    key: string | null,
    ask: () => Promise<Result<T>>,
): T | null | undefined {
    const [held, setHeld] = useState<{ key: string; value: T | null }>();
    const read = useEffectEvent(ask);

    useEffect(() => {
        if (key === null) {
            return undefined;
        }

        let alive = true;

        fireAndForget(
            read().then((result) => {
                if (alive) {
                    setHeld({ key, value: result.ok ? result.value : null });
                }
            }),
        );

        return () => {
            alive = false;
        };
    }, [key]);

    return held?.key === key ? held.value : undefined;
}
