import { type CollectionRun, redactedText } from '@mandor/runner';

import type { Output } from '../cli/cli-io.js';
import { secretSentences } from '../run/secrets-hint.js';
import { byCause } from './cause-of.js';
import { scriptsSkippedOf } from './scripts-skipped-of.js';
import { failureText, markOf } from './terminal-step.js';

const STOPPED: Record<NonNullable<CollectionRun['stopped']>, string> = {
    bail: 'Stopped at the first request that did not pass (--bail).',
    cancelled: 'Cancelled: what ran is above, and the rest did not run.',
};

/** Wide enough for the longest label of the totals, Unreadable: the values start in one column. */
const LABEL_WIDTH = 10;

function row(label: string, value: string): string {
    return `${label.padStart(LABEL_WIDTH)}  ${value}\n`;
}

/** A count in its tone, dim when it is zero: a zero is nothing to look at. */
function count(value: number, word: string, tone: 'green' | 'red', output: Output): string {
    return output.paint(value === 0 ? 'dim' : tone, `${String(value)} ${word}`);
}

function tally(total: number, failed: number, output: Output): string {
    return [
        count(total - failed, 'passed', 'green', output),
        count(failed, 'failed', 'red', output),
        output.paint('dim', `${String(total)} total`),
    ].join('  ');
}

function durationText(ms: number): string {
    return ms < 1000 ? `${String(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** The requests that failed, told again, and the files that could not be read; none if all passed. */
function failures(run: CollectionRun, output: Output): string {
    const failed = byCause(run.steps.filter((step) => !step.passed)).map((steps) =>
        failureText(steps, output),
    );
    const unreadable = run.unreadable.map(
        (each) =>
            `${markOf(false, output)} ${redactedText(each.name)}  ` +
            `${output.paint('red', 'could not be read')}: ${redactedText(each.message)}\n`,
    );
    const lines = [...failed, ...unreadable];

    if (lines.length === 0) {
        return '';
    }

    return `\n${output.paint('bold', 'Failures')}\n\n${lines.join('')}`;
}

function totals(run: CollectionRun, output: Output): string {
    const { requests, failed, tests, testsFailed } = run.totals;
    const unreadable = run.unreadable.length;

    return [
        row('Requests', tally(requests, failed, output)),
        row('Tests', tally(tests, testsFailed, output)),
        unreadable === 0 ? '' : row('Unreadable', output.paint('red', String(unreadable))),
        row('Duration', durationText(run.durationMs)),
    ].join('');
}

/**
 * What no test checked, told under the totals though the run passed: a request that answered
 * with an error and no test to say it matters is a pass nobody verified. Nothing when all were.
 */
function notVerified(run: CollectionRun, output: Output): string {
    const { unverified } = run.totals;

    if (unverified === 0) {
        return '';
    }

    const which = unverified === 1 ? 'it' : 'them';
    const count = output.paint(
        'yellow',
        `○ ${String(unverified)} not verified: no test checked ${which}.`,
    );
    const skipped = scriptsSkippedOf(run)
        ? `${output.paint('yellow', 'Scripts were skipped: no test ran.')}\n`
        : '';

    return `${count}\n${skipped}\n`;
}

/** What to do about the secrets some request sent as `{{name}}`, told once; nothing when none. */
function withheld(run: CollectionRun, output: Output): string {
    const sentences = secretSentences(
        run.steps.map((step) => step.withheldCauses),
        'terminal',
    );
    const lines = sentences.map((line) => `${output.paint('yellow', redactedText(line))}\n`);

    return lines.length === 0 ? '' : `${lines.join('')}\n`;
}

function verdict(run: CollectionRun, output: Output): string {
    const word = run.passed ? output.paint('green', 'Passed') : output.paint('red', 'Failed');
    const stopped = run.stopped === null ? '' : `${output.paint('yellow', STOPPED[run.stopped])}\n`;

    return `${markOf(run.passed, output)} ${word}\n${stopped}`;
}

/**
 * Sums a run up once it ends: the failures again, so a long log need not be scrolled back for
 * them; the totals; what no test checked; and the verdict, with why the run stopped early if it did.
 */
export function terminalSummary(run: CollectionRun, output: Output): void {
    output.write(
        `${failures(run, output)}\n${totals(run, output)}\n${notVerified(run, output)}${withheld(run, output)}${verdict(run, output)}`,
    );
}
