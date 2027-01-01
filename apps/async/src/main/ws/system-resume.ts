import { powerMonitor } from 'electron';

/** Tells `listener` each time the machine wakes from sleep, until the returned function runs. */
export function onSystemResume(listener: () => void): () => void {
    powerMonitor.on('resume', listener);

    return () => {
        powerMonitor.off('resume', listener);
    };
}
