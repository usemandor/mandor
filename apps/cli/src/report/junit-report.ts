import { type CollectionRun, type CollectionRunStep, redactedText } from '@mandor/runner';

import { consoleText } from './console-text.js';
import { contractLines, failedByContract } from './contract-lines.js';
import { shownLogs } from './shown-logs.js';
import { failureReason, TRAIL } from './terminal-step.js';
import { xmlAttribute, xmlText } from './xml-text.js';

const NO_TIME = '0.000';

function seconds(ms: number): string {
    return (ms / 1000).toFixed(3);
}

/** Every value hidden of secrets before it is escaped: the escape would hide it from the match. */
function attributes(pairs: Record<string, string>): string {
    return Object.entries(pairs)
        .map(([name, value]) => ` ${name}="${xmlAttribute(redactedText(value))}"`)
        .join('');
}

function testcase(pairs: Record<string, string>, inner: string): string {
    if (inner === '') {
        return `    <testcase${attributes(pairs)}/>\n`;
    }

    return `    <testcase${attributes(pairs)}>\n${inner}    </testcase>\n`;
}

function problem(tag: 'error' | 'failure', type: string, message: string): string {
    return `      <${tag}${attributes({ type, message })}>${xmlText(redactedText(message))}</${tag}>\n`;
}

function suite(pairs: Record<string, string>, cases: readonly string[], out = ''): string {
    return `  <testsuite${attributes(pairs)}>\n${cases.join('')}${out}  </testsuite>\n`;
}

/**
 * What CI shows beside a request: that no test checked it, when it passed on that, what its
 * contract has to say when that did not fail it, then what its scripts wrote, a line each behind
 * its level. It is no `<skipped>`: the request ran.
 */
function systemOut(step: CollectionRunStep): string {
    const unverified = !step.verified && step.failure === null ? 'not verified: no test ran\n' : '';
    const told = failedByContract(step) ? [] : contractLines(step);
    const notices = told.map((line) => `${line}\n`).join('');
    const { logs, omitted } = shownLogs(step.logs);
    const written = logs.map((log) => `[${log.level}] ${consoleText(log)}\n`).join('');
    const more =
        omitted === 0 ? '' : `… ${String(omitted)} more lines; the JSON report holds them all\n`;
    const lines = `${unverified}${notices}${written}${more}`;

    if (lines === '') {
        return '';
    }

    return `    <system-out>${xmlText(redactedText(lines))}</system-out>\n`;
}

/** What a request failed for on its own: an error when no answer came, a failure a strict run gave it. */
function requestProblem(step: CollectionRunStep): string {
    if (step.error !== null) {
        return problem('error', step.error.code, step.error.message);
    }

    const reason = failureReason(step);

    if (step.failure === null || reason === null) {
        return '';
    }

    const told = failedByContract(step) ? contractLines(step) : [];

    return problem('failure', step.failure, [reason, ...told].join('\n'));
}

/** A request failed with no test to say it, only a strict run's reason: one more failure. */
function reasonFailures(step: CollectionRunStep): number {
    return failureReason(step) === null ? 0 : 1;
}

/**
 * What JUnit has no element for, said of one request inside its suite, the one place JUnit takes
 * properties: whether a test checked it, and whether its scripts were left out. Added up over
 * the suites, they give the totals the terminal and the JSON tell.
 */
function properties(step: CollectionRunStep): string {
    const pairs = [
        { name: 'verified', value: String(step.verified) },
        { name: 'scriptsSkipped', value: String(step.scriptsSkipped) },
    ];
    const lines = pairs.map((pair) => `      <property${attributes(pair)}/>\n`).join('');

    return `    <properties>\n${lines}    </properties>\n`;
}

/** One request as a suite: the request is a case that errs when no answer came, each test another. */
function stepSuite(step: CollectionRunStep): string {
    const name = step.trail.join(TRAIL);
    const failures = step.tests.filter((test) => !test.passed).length + reasonFailures(step);
    const request = testcase(
        { name: step.name, classname: name, time: seconds(step.durationMs) },
        requestProblem(step),
    );
    const tests = step.tests.map((test) =>
        testcase(
            { name: test.name, classname: name, time: NO_TIME },
            test.passed ? '' : problem('failure', 'test', test.message ?? 'The test did not pass.'),
        ),
    );

    return suite(
        {
            name,
            tests: String(1 + step.tests.length),
            failures: String(failures),
            errors: String(step.error === null ? 0 : 1),
            time: seconds(step.durationMs),
        },
        [properties(step), request, ...tests],
        systemOut(step),
    );
}

/** What could not be read, as errors of a suite of its own; none when everything was read. */
function unreadableSuite(run: CollectionRun): string {
    const count = String(run.unreadable.length);
    const cases = run.unreadable.map((each) =>
        testcase(
            { name: each.name, classname: each.id, time: NO_TIME },
            problem('error', 'unreadable', each.message),
        ),
    );

    if (cases.length === 0) {
        return '';
    }

    return suite(
        { name: 'unreadable', tests: count, failures: '0', errors: count, time: NO_TIME },
        cases,
    );
}

/**
 * The run as JUnit XML, the file CI systems draw test results from. Written by hand: the format
 * is a dozen elements, and every text in it goes through the same escape and the same redaction.
 */
export function junitReport(run: CollectionRun): string {
    const errors = run.steps.filter((step) => step.error !== null).length + run.unreadable.length;
    const tests = run.steps.length + run.totals.tests + run.unreadable.length;
    const reasoned = run.steps.reduce((total, step) => total + reasonFailures(step), 0);
    const head = attributes({
        name: 'mandor',
        tests: String(tests),
        failures: String(run.totals.testsFailed + reasoned),
        errors: String(errors),
        time: seconds(run.durationMs),
    });
    const suites = run.steps.map(stepSuite).join('');

    return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites${head}>\n${suites}${unreadableSuite(run)}</testsuites>\n`;
}
