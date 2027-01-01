import { type LiveAnswer, redactAnswer } from '@mandor/runner';
import type { HttpResponse } from '@mandor/schema';

import type { CliIo, Output } from '../cli/cli-io.js';
import { terminalText } from '../cli/terminal-text.js';
import { statusText } from '../report/status-text.js';

/** What an answer of events is written by while it arrives; `started` once its head was told. */
export type LiveTeller = LiveAnswer & { started: () => boolean };

type Event = Parameters<LiveAnswer['events']>[0]['events'][number];

function headText({ status, headers }: HttpResponse, output: Output): string {
    const lines = headers.map(([name, value]) => `${name}: ${value}\n`).join('');

    return `${statusText(status, output)}\n${terminalText(String(redactAnswer(lines)))}\n`;
}

/** One event as the stream wrote it: its name, each line of its data and the blank line. */
function eventText({ event, data }: Event): string {
    const name = event === undefined ? '' : `event: ${event}\n`;
    const lines = data.split('\n').map((line) => `data: ${line}\n`);

    return `${name}${lines.join('')}\n`;
}

/** Writes an answer of events as it arrives, every secret hidden, for whoever reads a terminal. */
export function liveTeller({ out, err }: Pick<CliIo, 'out' | 'err'>): LiveTeller {
    let started = false;

    return {
        head: (response) => {
            started = true;
            out.write(headText(response, out));
        },
        events: (piece) => {
            const text = piece.events.map(eventText).join('');

            out.write(terminalText(String(redactAnswer(text))));
        },
        oversized: () => {
            err.write(
                `${err.paint('yellow', 'warning')}: an event too large to show was left out.\n`,
            );
        },
        started: () => started,
    };
}
