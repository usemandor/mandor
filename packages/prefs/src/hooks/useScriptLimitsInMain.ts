import { scriptsConfigureRequestSchema } from '@mandor/ipc';
import type { ResolvedPreferenceValues } from '@mandor/schema';
import { bridge, fireAndForget } from '@mandor/shell';
import { useEffect } from 'react';

/**
 * Scripts run in main, which keeps the limits the person chose and takes them from nobody else: it
 * is told once the window is up and at every change.
 */
export function useScriptLimitsInMain(values: ResolvedPreferenceValues): void {
    const maxSeconds = values['scripts.maxSeconds'];
    const maxBodyMb = values['scripts.maxBodyMb'];

    useEffect(() => {
        const choice = scriptsConfigureRequestSchema.safeParse({
            maxSeconds: Number(maxSeconds),
            maxBodyMb: Number(maxBodyMb),
        });

        if (choice.success) {
            fireAndForget(bridge.scripts.configure(choice.data));
        }
    }, [maxSeconds, maxBodyMb]);
}
