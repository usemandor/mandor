import { type CollectionRunStep, redactedText, type RequestRan } from '@mandor/runner';
import { bodyTextOf, type HttpResponse } from '@mandor/schema';

import type { CliIo, Output } from '../cli/cli-io.js';
import { terminalText } from '../cli/terminal-text.js';
import { redirectLines, timeText } from '../report/exchange-lines.js';
import { statusText } from '../report/status-text.js';
import type { OutResult } from './out-file.js';
import type { Saved } from './save-sent.js';

/** A send as it ended: what came back, what it has to say, and what `--out` and `--save` did. */
export type SendTold = {
    ran: RequestRan;
    warnings: string[];
    out: OutResult;
    saved: Saved | null;
};

type Omitted = 'binary' | 'large';

/** A body as it is told: its text, or why it is not shown and how big it was. */
type ToldBody =
    { text: string } | { writtenTo: string; bytes: number } | { omitted: Omitted; bytes: number };

const WHY_OMITTED: Readonly<Record<Omitted, string>> = {
    binary: 'not text',
    large: 'too large to show',
};

function toldBody(response: HttpResponse, out: OutResult): ToldBody | null {
    const bytes = response.sizes.bodyBytes;

    if (out !== null && 'written' in out) {
        return { writtenTo: out.written, bytes };
    }

    if (response.body === null) {
        return null;
    }

    if ('ref' in response.body) {
        return { omitted: 'large', bytes };
    }

    const text = bodyTextOf(response);

    return text === undefined ? { omitted: 'binary', bytes } : { text };
}

function bodyLines(body: ToldBody | null): string {
    if (body === null) {
        return '';
    }

    if ('text' in body) {
        return `\n${body.text}\n`;
    }

    if ('writtenTo' in body) {
        return `\nBody written to ${body.writtenTo} (${String(body.bytes)} bytes).\n`;
    }

    const why = WHY_OMITTED[body.omitted];

    return `\n${String(body.bytes)} bytes, ${why}: write them with --out <file>.\n`;
}

/** The status, the time, the headers and the body, as a terminal may receive them. */
function answerText(
    step: CollectionRunStep,
    response: HttpResponse,
    out: OutResult,
    output: Output,
): string {
    const head = `${statusText(step.status, output)}  ${output.paint('dim', timeText(step))}\n`;
    const redirects = redirectLines(step).map((line) => `${line}\n`);
    const headers = response.headers.map(([name, value]) => `${name}: ${value}\n`);
    const rest = `${redirects.join('')}${headers.join('')}${bodyLines(toldBody(response, out))}`;

    return `${head}${terminalText(rest)}`;
}

function savedText(saved: Saved): string {
    if ('error' in saved) {
        return `The request was not saved: ${saved.error}`;
    }

    const pending = saved.commitError === undefined ? '' : ` Not committed: ${saved.commitError}`;

    return `Saved as ${saved.id}.${pending}`;
}

/** What goes to the side of the answer: the warnings and failures, and what was saved. */
function besideAnswer(io: CliIo, { ran, warnings, out, saved }: SendTold): void {
    const { error } = ran.step;

    for (const warning of warnings) {
        io.err.write(`${io.err.paint('yellow', 'warning')}: ${terminalText(warning)}\n`);
    }

    if (error !== null) {
        const message = terminalText(redactedText(error.message));

        io.err.write(`${io.err.paint('red', 'error')}: ${message}\n`);
    }

    if (out !== null && 'failed' in out) {
        io.err.write(`${io.err.paint('red', 'error')}: ${out.failed}\n`);
    }

    if (saved !== null) {
        io.err.write(`${terminalText(savedText(saved))}\n`);
    }
}

function json({ ran, warnings, out, saved }: SendTold): string {
    const { step, response } = ran;
    const { status, durationMs, serverMs, redirects, error } = step;

    return `${JSON.stringify(
        {
            status,
            statusText: response?.statusText ?? null,
            headers: response?.headers ?? [],
            body: response === null ? null : toldBody(response, out),
            durationMs,
            serverMs,
            redirects,
            incomplete: response?.incomplete,
            error,
            undefinedVariables: step.undefinedVariables,
            secretsWithheld: step.secretsWithheld,
            warnings,
            outError: out !== null && 'failed' in out ? out.failed : undefined,
            saved: saved ?? undefined,
        },
        null,
        2,
    )}\n`;
}

/** Tells a send: one JSON document for a program, or the answer for whoever reads a terminal. */
export function sendReport(io: CliIo, asJson: boolean, told: SendTold): void {
    const { ran, out } = told;

    if (asJson) {
        io.out.write(json(told));

        return;
    }

    if (ran.response !== null) {
        io.out.write(answerText(ran.step, ran.response, out, io.out));
    }

    besideAnswer(io, told);
}
