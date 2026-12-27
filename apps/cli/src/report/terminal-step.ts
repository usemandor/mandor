import { type CollectionRunStep, redactedText, type StepFailure } from '@mandor/runner';
import type { ChainLog } from '@mandor/schema';

import type { Output, Tone } from '../cli/cli-io.js';
import { consoleText } from './console-text.js';
import { contractLines, failedByContract } from './contract-lines.js';
import { statusText } from './status-text.js';

/** How the names from the collection down to a request are joined where a person reads them. */
export const TRAIL = ' › ';

/** Wide enough for the longest method, OPTIONS: the names after it start in one column. */
const METHOD_WIDTH = 7;

/** Where the lines under a request start: its tests, its error and its console. */
const DETAIL = '    ';

const LEVEL_TONES: Record<ChainLog['level'], Tone> = {
    log: 'dim',
    info: 'dim',
    warn: 'yellow',
    error: 'red',
};

/** Wide enough for the longest level, error: the lines of the console start in one column. */
const LEVEL_WIDTH = 5;

/** The method a request wears, padded so the names after it line up; blank when it wears none. */
export function methodText(method: string | null): string {
    return (method ?? '').padEnd(METHOD_WIDTH);
}

export function markOf(passed: boolean, output: Output): string {
    return passed ? output.paint('green', '✓') : output.paint('red', '✗');
}

/** A request that passed on nothing a test checked wears a circle: it is not the check of a pass. */
function stepMark(step: CollectionRunStep, output: Output): string {
    return step.passed && !step.verified
        ? output.paint('yellow', '○')
        : markOf(step.passed, output);
}

/**
 * Why a strict run failed a request its tests did not, by how it failed. The other two ways
 * to fail tell themselves: a test that did not pass, an error that came instead of an answer.
 */
const FAILURE_REASONS: Record<StepFailure, (step: CollectionRunStep) => string | null> = {
    error: () => null,
    tests: () => null,
    status: (step) => `HTTP ${String(step.status)}, no test checked it`,
    'graphql-errors': () => 'GraphQL errors, no test checked it',
    'graphql-unread': () => 'GraphQL answer too large to check for errors, no test checked it',
    contract: () => 'The answer differs from what the request documents',
};

/** The reason a request failed with no test and no error to say it; null when those say it. */
export function failureReason(step: CollectionRunStep): string | null {
    return step.failure === null ? null : FAILURE_REASONS[step.failure](step);
}

function reasonLines(step: CollectionRunStep, output: Output): string[] {
    const reason = failureReason(step);

    return reason === null ? [] : [`${DETAIL}${output.paint('red', reason)}\n`];
}

/** The secrets a request sent as `{{name}}`, by their names. */
function withheldLines(step: CollectionRunStep, output: Output): string[] {
    const { secretsWithheld } = step;

    if (secretsWithheld === undefined) {
        return [];
    }

    const names = redactedText(secretsWithheld.join(', '));

    return [`${DETAIL}${output.paint('yellow', `secrets withheld: ${names}`)}\n`];
}

/** A request by its mark, its method and its names: how every line that tells of it starts. */
function headOf(step: CollectionRunStep, output: Output): string {
    const method = output.paint('bold', methodText(step.method));
    const operation =
        step.operationName === undefined
            ? ''
            : ` ${output.paint('dim', `(${redactedText(step.operationName)})`)}`;

    return `${stepMark(step, output)} ${method} ${redactedText(step.trail.join(TRAIL))}${operation}`;
}

function testLines(tests: CollectionRunStep['tests'], output: Output): string[] {
    return tests.map((test) => {
        const head = `${DETAIL}${markOf(test.passed, output)} ${redactedText(test.name)}\n`;

        if (test.passed || test.message === undefined) {
            return head;
        }

        return `${head}${DETAIL}  ${output.paint('dim', redactedText(test.message))}\n`;
    });
}

/** What the contract says of a request: red when it failed it, yellow when it only tells. */
function noticeLines(step: CollectionRunStep, output: Output): string[] {
    const tone: Tone = failedByContract(step) ? 'red' : 'yellow';

    return contractLines(step).map((line) => `${DETAIL}${output.paint(tone, line)}\n`);
}

function errorLines(step: CollectionRunStep, output: Output): string[] {
    if (step.error === null) {
        return [];
    }

    const { code, message } = step.error;

    return [`${DETAIL}${output.paint('red', redactedText(`${code}: ${message}`))}\n`];
}

/** What the scripts wrote, each line behind its level; a line that breaks keeps its column. */
function consoleLines(step: CollectionRunStep, output: Output): string[] {
    const hang = `\n${DETAIL}${' '.repeat(LEVEL_WIDTH + 1)}`;

    return step.logs.map((log) => {
        const level = output.paint(LEVEL_TONES[log.level], log.level.padEnd(LEVEL_WIDTH));

        return `${DETAIL}${level} ${redactedText(consoleText(log)).replaceAll('\n', hang)}\n`;
    });
}

/**
 * Tells one request as it ends: its mark, method and names, the status it got and its time;
 * then its tests, its error and what its scripts wrote.
 */
export function terminalStep(step: CollectionRunStep, output: Output): void {
    const time = output.paint('dim', `${String(step.durationMs)} ms`);
    const details = [
        ...testLines(step.tests, output),
        ...errorLines(step, output),
        ...reasonLines(step, output),
        ...withheldLines(step, output),
        ...noticeLines(step, output),
        ...consoleLines(step, output),
    ];

    output.write(`${headOf(step, output)}  ${statusText(step.status, output)}  ${time}\n`);
    output.write(details.join(''));
}

/** Why a request failed, told again at the end of a run: its tests that failed, its error, its reason. */
export function failureText(step: CollectionRunStep, output: Output): string {
    const failed = step.tests.filter((test) => !test.passed);

    return [
        `${headOf(step, output)}\n`,
        ...testLines(failed, output),
        ...errorLines(step, output),
        ...reasonLines(step, output),
        ...(failedByContract(step) ? noticeLines(step, output) : []),
    ].join('');
}
