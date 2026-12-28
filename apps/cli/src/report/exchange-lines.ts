import type { CollectionRunStep } from '@mandor/runner';

/** The time of a step and, apart, that of its exchange with the server. */
export function timeText({ durationMs, serverMs }: CollectionRunStep): string {
    const whole = `${String(durationMs)} ms`;

    return serverMs === undefined ? whole : `${whole}, server ${String(serverMs)} ms`;
}

/** One line per redirect of a step: its status, where from, and the method it went on with. */
export function redirectLines({ redirects = [] }: CollectionRunStep): string[] {
    return redirects.map(({ status, from, to, method }) => {
        const went = method === undefined ? to : `${method} ${to}`;

        return `redirect ${String(status)} ${from} → ${went}`;
    });
}
