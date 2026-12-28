import { type CollectionRunEvent, redactedText } from '@mandor/runner';

import type { Output } from '../cli/cli-io.js';
import { causeOf } from './cause-of.js';
import { LiveLine } from './live-line.js';
import { methodText, terminalStep, TRAIL } from './terminal-step.js';

/** What the heading of a run names: the workspace, and the environment it resolves against. */
export type RunHeading = { workspace: string; environment: string | null };

/** The terminal as a run goes: told each event, and told to step aside for a line of its own. */
export type TerminalRun = {
    onEvent: (event: CollectionRunEvent) => void;
    /** Erases the line in flight, so a warning written now starts on a clean line. */
    interrupt: () => void;
    dispose: () => void;
};

type Started = Extract<CollectionRunEvent, { kind: 'started' }>;

type Ended = Exclude<CollectionRunEvent, Started>;

function headingText(heading: RunHeading, total: number, output: Output): string {
    const environment =
        heading.environment === null ? 'no environment' : `environment ${heading.environment}`;
    const requests = `${String(total)} request${total === 1 ? '' : 's'}`;
    const workspace = output.paint('bold', redactedText(heading.workspace));

    return `${workspace}  ${output.paint('dim', `${redactedText(environment)} · ${requests}`)}\n\n`;
}

/** The line in flight: what is being sent, and how far the run is. */
function flightText(event: Started): string {
    const names = redactedText(event.trail.join(TRAIL));

    return `${methodText(event.method)} ${names}  ${String(event.index + 1)}/${String(event.total)}`;
}

/**
 * What the terminal tells while a run goes: its heading once the first request starts, a line
 * with a spinner while a request is in flight, and each request as it ends.
 */
export function terminalRun(output: Output, heading: RunHeading): TerminalRun {
    const live = new LiveLine(output);
    const causes = new Set<string>();
    let headed = false;

    function started(event: Started): void {
        if (!headed) {
            output.write(headingText(heading, event.total, output));
            headed = true;
        }

        live.show(flightText(event));
    }

    function ended(step: Ended['step']): void {
        const cause = causeOf(step);

        live.clear();
        terminalStep(step, output, cause !== null && causes.has(cause));

        if (cause !== null) {
            causes.add(cause);
        }
    }

    return {
        onEvent: (event) => {
            if (event.kind === 'started') {
                started(event);

                return;
            }

            ended(event.step);
        },
        interrupt: () => {
            live.clear();
        },
        dispose: () => {
            live.dispose();
        },
    };
}
