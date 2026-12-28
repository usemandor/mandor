import { type CollectionRunStep, rememberSessionSecrets } from '@mandor/runner';
import { describe, expect, it } from 'vitest';

import { junitReport } from '../../../src/report/junit-report.js';
import { FAILED, FOUR, PASSED, RUN, SECRET, STRICT_FAILED, UNVERIFIED } from '../support/runs.js';

/** What a suite says of its request before its cases: whether a test checked it, scripts run. */
function said(verified: boolean): string {
    return (
        '    <properties>\n' +
        `      <property name="verified" value="${String(verified)}"/>\n` +
        '      <property name="scriptsSkipped" value="false"/>\n' +
        '    </properties>\n'
    );
}

describe('the junit report', () => {
    it('counts the requests, their tests and what could not be read', () => {
        const text = junitReport(RUN);

        expect(
            text.startsWith(
                '<?xml version="1.0" encoding="UTF-8"?>\n<testsuites name="mandor" tests="5" failures="1" errors="2" time="1.234">\n',
            ),
        ).toBe(true);
        expect(text.endsWith('</testsuites>\n')).toBe(true);
    });

    it('tells each request as a suite: the request, each of its tests, and what its scripts wrote', () => {
        expect(junitReport(RUN)).toContain(
            '  <testsuite name="Orders › Create" tests="2" failures="0" errors="0" time="0.012">\n' +
                said(true) +
                '    <testcase name="Create" classname="Orders › Create" time="0.012"/>\n' +
                '    <testcase name="is created" classname="Orders › Create" time="0.000"/>\n' +
                '    <system-out>[log] created 42\n</system-out>\n' +
                '  </testsuite>\n',
        );
    });

    it('writes no system-out for a request whose scripts wrote nothing', () => {
        expect(junitReport({ ...RUN, steps: [FAILED], unreadable: [] })).not.toContain(
            'system-out',
        );
    });

    it('tells a notice of the run by its code and values, escaped and with no secret', () => {
        rememberSessionSecrets([SECRET]);

        const logs: CollectionRunStep['logs'] = [
            { level: 'warn', notice: 'secret-unreadable', params: { name: 'token' } },
            { level: 'error', text: `<${SECRET}>` },
        ];

        expect(junitReport({ ...RUN, steps: [{ ...PASSED, logs }] })).toContain(
            '<system-out>[warn] secret-unreadable name=token\n[error] &lt;[redacted]&gt;\n</system-out>',
        );
    });

    it('writes the first lines of a long console and how many more there are', () => {
        const logs = Array.from({ length: 60 }, () => ({ level: 'log' as const, text: 'tick' }));
        const report = junitReport({ ...RUN, steps: [{ ...PASSED, logs }], unreadable: [] });

        expect(report.match(/\[log\] tick/g)).toHaveLength(50);
        expect(report).toContain('… 10 more lines; the JSON report holds them all\n');
    });

    it('tells a failed test as a failure, and a request with no answer as an error', () => {
        const text = junitReport(RUN);

        expect(text).toContain(
            '      <error type="request-unreachable" message="connect ECONNREFUSED">connect ECONNREFUSED</error>\n',
        );
        expect(text).toContain(
            '      <failure type="test" message="expected 1, got 0">expected 1, got 0</failure>\n',
        );
    });

    it('tells what could not be read as errors of a suite of its own, and none when all was read', () => {
        expect(junitReport(RUN)).toContain(
            '  <testsuite name="unreadable" tests="1" failures="0" errors="1" time="0.000">\n' +
                '    <testcase name="broken" classname="orders/broken" time="0.000">\n' +
                '      <error type="unreadable" message="not yaml">not yaml</error>\n',
        );
        expect(junitReport({ ...RUN, unreadable: [] })).not.toContain('unreadable');
    });

    it('escapes every name, and hides every secret before it', () => {
        rememberSessionSecrets([SECRET]);

        const text = junitReport({
            ...RUN,
            steps: [{ ...PASSED, name: `<${SECRET}> & co` }],
            unreadable: [],
        });

        expect(text).toContain('<testcase name="&lt;[redacted]&gt; &amp; co"');
        expect(text).not.toContain(SECRET);
    });
});

describe('the junit report of what no test checked', () => {
    /** A request that passed on nothing is a request that ran: `<skipped>` would say it did not. */
    it('tells a request no test checked in its system-out, and never as skipped', () => {
        const text = junitReport({ ...RUN, steps: [UNVERIFIED], unreadable: [] });

        expect(text).toContain(
            '  <testsuite name="Orders › Ping" tests="1" failures="0" errors="0" time="0.005">\n' +
                said(false) +
                '    <testcase name="Ping" classname="Orders › Ping" time="0.005"/>\n' +
                '    <system-out>not verified: no test ran\n</system-out>\n',
        );
        expect(text).not.toContain('<skipped');
    });

    it('puts the not verified line before what the scripts wrote', () => {
        const logs: CollectionRunStep['logs'] = [{ level: 'log', text: 'pinged' }];

        expect(junitReport({ ...RUN, steps: [{ ...UNVERIFIED, logs }], unreadable: [] })).toContain(
            '<system-out>not verified: no test ran\n[log] pinged\n</system-out>',
        );
    });

    it('tells nothing of it for a request a test checked', () => {
        expect(junitReport({ ...RUN, steps: [PASSED], unreadable: [] })).not.toContain(
            'not verified',
        );
    });

    it.each([
        {
            what: 'its status',
            step: STRICT_FAILED,
            tag: '      <failure type="status" message="HTTP 500, no test checked it">HTTP 500, no test checked it</failure>\n',
        },
        {
            what: 'its GraphQL errors',
            step: { ...STRICT_FAILED, status: 200, failure: 'graphql-errors' as const },
            tag: '      <failure type="graphql-errors" message="GraphQL errors, no test checked it">GraphQL errors, no test checked it</failure>\n',
        },
        {
            what: 'a GraphQL answer too large to check for errors',
            step: { ...STRICT_FAILED, status: 200, failure: 'graphql-unread' as const },
            tag: '      <failure type="graphql-unread" message="GraphQL answer too large to check for errors, no test checked it">GraphQL answer too large to check for errors, no test checked it</failure>\n',
        },
    ])(
        'tells a strict run failed a request no test checked for $what, counted in its suite',
        ({ step, tag }) => {
            const text = junitReport({ ...RUN, steps: [step], unreadable: [] });

            expect(text).toContain(
                '  <testsuite name="Orders › Delete" tests="1" failures="1" errors="0" time="0.009">\n' +
                    said(false) +
                    '    <testcase name="Delete" classname="Orders › Delete" time="0.009">\n' +
                    `${tag}    </testcase>\n`,
            );
            expect(text).not.toContain('not verified');
        },
    );

    it('counts those failures in the run, beside the tests that failed', () => {
        expect(
            junitReport(FOUR).startsWith(
                '<?xml version="1.0" encoding="UTF-8"?>\n<testsuites name="mandor" tests="6" failures="2" errors="0" time="0.800">\n',
            ),
        ).toBe(true);
    });

    /**
     * JUnit has room for properties only inside a suite: each request says in its own whether a
     * test checked it and whether its scripts were skipped, and the run adds them up.
     */
    it('says in the suite of each request whether a test checked it and whether its scripts ran', () => {
        const text = junitReport(FOUR);
        const suites = text.split('<testsuite ').length - 1;

        expect(text).not.toMatch(/<testsuites[^>]*>\n {2}<properties>/u);
        expect(text.match(/<testsuite [^>]*>\n {4}<properties>\n/gu)).toHaveLength(suites);
        expect(text.split('<property name="verified" value="false"/>').length - 1).toBe(
            FOUR.totals.unverified,
        );
        expect(text).toContain('      <property name="scriptsSkipped" value="false"/>\n');

        const skipped = [PASSED, UNVERIFIED].map((step) => ({ ...step, scriptsSkipped: true }));

        expect(junitReport({ ...FOUR, steps: skipped })).toContain(
            '      <property name="scriptsSkipped" value="true"/>\n',
        );
    });
});
