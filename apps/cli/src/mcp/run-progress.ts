import { type CollectionRunEvent, redactedText } from '@mandor/runner';
import type { ServerContext } from '@modelcontextprotocol/server';

export type TellRun = (event: CollectionRunEvent) => void;

/**
 * Tells a client that asked for it how far a run is: one notification for each request that
 * ended, by its name and whether it passed. A client that sent no progress token is told nothing.
 */
export function runProgress({ mcpReq }: ServerContext): TellRun | undefined {
    const progressToken = mcpReq._meta?.progressToken;
    let total = 0;
    let progress = 0;

    if (progressToken === undefined) {
        return undefined;
    }

    return (event) => {
        if (event.kind === 'started') {
            total = event.total;

            return;
        }

        const { name, passed } = event.step;
        const message = `${redactedText(name)}: ${passed ? 'passed' : 'failed'}`;

        progress += 1;
        // A client that is gone hears nothing: the run goes on and answers as it would.
        void mcpReq
            .notify({
                method: 'notifications/progress',
                params: { progressToken, progress, total, message },
            })
            .catch(() => undefined);
    };
}
