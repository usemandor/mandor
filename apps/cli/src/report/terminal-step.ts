import { type CollectionRunStep, redactedText, type StepFailure } from '@mandor/runner';
import type { ChainLog } from '@mandor/schema';

import type { Output, Tone } from '../cli/cli-io.js';
import { consoleText } from './console-text.js';
import { contractLines, failedByContract } from './contract-lines.js';
import { redirectLines, timeText } from './exchange-lines.js';
import { shownLogs } from './shown-logs.js';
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
    'contract-sent-body': () => 'The server accepted a body the schema of the request refuses',
    'contract-undocumented': (step) =>
        `The request documents no answer of status ${String(step.status)}`,
    'contract-unchecked': () => 'The answer was not judged against its schema',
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

/** The variables a request went written with because nothing defines them. */
function undefinedLines(step: CollectionRunStep, output: Output): string[] {
    const { undefinedVariables } = step;

    if (undefinedVariables === undefined) {
        return [];
    }

    const told = redactedText(`undefined variables: ${undefinedVariables.join(', ')}`);

    return [`${DETAIL}${output.paint('yellow', told)}\n`];
}

function hopLines(step: CollectionRunStep, output: Output): string[] {
    return redirectLines(step).map(
        (line) => `${DETAIL}${output.paint('dim', redactedText(line))}\n`,
    );
}

/** Where the redirect of a request led, when it was not followed for not being HTTP. */
function notFollowedLines(step: CollectionRunStep, output: Output): string[] {
    const { redirectNotFollowed } = step;

    if (redirectNotFollowed === undefined) {
        return [];
    }

    const told = redactedText(`redirect not followed: ${redirectNotFollowed}`);

    return [`${DETAIL}${output.paint('yellow', told)}\n`];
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

/** A text of a script with its breaks kept in the column its first line starts at. */
function hung(text: string, column: number): string {
    return redactedText(text).replaceAll('\n', `\n${' '.repeat(column)}`);
}

/** Where the name of a case starts, past its mark, and where its message does. */
const TEST_COLUMN = DETAIL.length + 2;

function testLines(tests: CollectionRunStep['tests'], output: Output): string[] {
    return tests.map((test) => {
        const name = hung(test.name, TEST_COLUMN);
        const head = `${DETAIL}${markOf(test.passed, output)} ${name}\n`;

        if (test.passed || test.message === undefined) {
            return head;
        }

        return `${head}${DETAIL}  ${output.paint('dim', hung(test.message, TEST_COLUMN))}\n`;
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

    const { logs, omitted } = shownLogs(step.logs);
    const lines = logs.map((log) => {
        const level = output.paint(LEVEL_TONES[log.level], log.level.padEnd(LEVEL_WIDTH));

        return `${DETAIL}${level} ${redactedText(consoleText(log)).replaceAll('\n', hang)}\n`;
    });

    if (omitted === 0) {
        return lines;
    }

    const more = `… ${String(omitted)} more lines of the console; --json holds them all`;

    return [...lines, `${DETAIL}${output.paint('dim', more)}\n`];
}

/** What stopped a request, or only that an earlier one already told it. */
function stoppedLines(step: CollectionRunStep, output: Output, told: boolean): string[] {
    if (told) {
        return [`${DETAIL}${output.paint('dim', 'same cause as above')}\n`];
    }

    return [...errorLines(step, output), ...undefinedLines(step, output)];
}

/**
 * Tells one request as it ends: its mark, method and names, the status it got and its time;
 * then its tests, its error and what its scripts wrote. `told` says an earlier request of the
 * run was stopped by the same cause, which is not written again.
 */
export function terminalStep(step: CollectionRunStep, output: Output, told = false): void {
    const time = output.paint('dim', timeText(step));
    const details = [
        ...hopLines(step, output),
        ...testLines(step.tests, output),
        ...stoppedLines(step, output, told),
        ...reasonLines(step, output),
        ...withheldLines(step, output),
        ...notFollowedLines(step, output),
        ...noticeLines(step, output),
        ...consoleLines(step, output),
    ];

    output.write(
        `${headOf(step, output)}  ${statusText(step.status, output, step.method)}  ${time}\n`,
    );
    output.write(details.join(''));
}

/** Why a request failed, told again at the end of a run: its tests that failed, its error, its reason. */
function detailText(step: CollectionRunStep, output: Output, error: string[]): string {
    const failed = step.tests.filter((test) => !test.passed);

    return [
        `${headOf(step, output)}\n`,
        ...testLines(failed, output),
        ...error,
        ...reasonLines(step, output),
        ...(failedByContract(step) ? noticeLines(step, output) : []),
    ].join('');
}

/** The requests one cause stopped, told again: one by one, and the cause once with how many. */
export function failureText(steps: readonly CollectionRunStep[], output: Output): string {
    const [first] = steps;

    if (first === undefined) {
        return '';
    }

    if (steps.length === 1) {
        return detailText(first, output, errorLines(first, output));
    }

    const shared = errorLines(first, output).join('').trimEnd();
    const many = output.paint('dim', `(${String(steps.length)} requests)`);

    return `${steps.map((step) => detailText(step, output, [])).join('')}${shared} ${many}\n`;
}
