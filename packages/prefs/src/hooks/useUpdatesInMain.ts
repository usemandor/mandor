import { updateConfigureRequestSchema } from '@mandor/ipc';
import type { ResolvedPreferenceValues } from '@mandor/schema';
import { bridge, fireAndForget } from '@mandor/shell';
import { useEffect } from 'react';

/**
 * Main looks for versions by itself and cannot read the settings, which live in this window: it is
 * told what the person chose once the window is up and at every change.
 */
export function useUpdatesInMain(values: ResolvedPreferenceValues): void {
    const mode = values['updates.mode'];
    const channel = values['updates.channel'];

    useEffect(() => {
        const choice = updateConfigureRequestSchema.safeParse({ mode, channel });

        if (choice.success) {
            fireAndForget(bridge.update.configure(choice.data));
        }
    }, [mode, channel]);
}
