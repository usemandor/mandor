import { rememberSessionSecrets } from '@mandor/runner';
import { describe, expect, it } from 'vitest';

import { failureText, terminalStep } from '../../../src/report/terminal-step.js';
import { FAILED, PASSED, SECRET, STRICT_FAILED, UNVERIFIED } from '../support/runs.js';
import { captured } from '../support/test-io.js';

describe('what the terminal tells of a request as it ends', () => {
    it('tells its method, names, status and time on one line; its tests and console under it', () => {
        const out = captured();

        terminalStep(PASSED, out);

        expect(out.text()).toBe(
            '✓ POST    Orders › Create  201 Created  12 ms\n' +
                '    ✓ is created\n' +
                '    log   created 42\n',
        );
        expect(out.tones).toEqual(
            expect.arrayContaining([
                ['bold', 'POST   '],
                ['green', '201 Created'],
                ['dim', '12 ms'],
                ['dim', 'log  '],
            ]),
        );
    });

    it('tells why a request failed: the test and its message, and the error', () => {
        const out = captured();

        terminalStep(FAILED, out);

        expect(out.text()).toBe(
            '✗ GET     Orders › List  —  3 ms\n' +
                '    ✗ has items\n      expected 1, got 0\n' +
                '    request-unreachable: connect ECONNREFUSED\n',
        );
        expect(out.tones).toContainEqual(['red', 'request-unreachable: connect ECONNREFUSED']);
    });

    /** A mark of its own, in text: a request that passed on nothing must not read as one a test checked. */
    it('marks a request no test checked with a circle, not with the check of one that passed', () => {
        const out = captured();

        terminalStep(UNVERIFIED, out);

        expect(out.text()).toBe('○ GET     Orders › Ping  200 OK  5 ms\n');
        expect(out.tones).toContainEqual(['yellow', '○']);
    });

    it.each([
        {
            what: 'a status of 400 or more',
            step: STRICT_FAILED,
            line: 'HTTP 500, no test checked it',
            head: '✗ DELETE  Orders › Delete  500 Internal Server Error  9 ms\n',
        },
        {
            what: 'errors of GraphQL',
            step: { ...STRICT_FAILED, status: 200, failure: 'graphql-errors' as const },
            line: 'GraphQL errors, no test checked it',
            head: '✗ DELETE  Orders › Delete  200 OK  9 ms\n',
        },
        {
            what: 'a GraphQL answer too large to check for errors',
            step: { ...STRICT_FAILED, status: 200, failure: 'graphql-unread' as const },
            line: 'GraphQL answer too large to check for errors, no test checked it',
            head: '✗ DELETE  Orders › Delete  200 OK  9 ms\n',
        },
        {
            what: 'an answer that differs from what it documents',
            step: { ...STRICT_FAILED, status: 200, failure: 'contract' as const },
            line: 'The answer differs from the schema the request documents',
            head: '✗ DELETE  Orders › Delete  200 OK  9 ms\n',
        },
    ])('tells a strict run failed a request no test checked for $what', ({ step, line, head }) => {
        const out = captured();

        terminalStep(step, out);

        expect(out.text()).toBe(`${head}    ${line}\n`);
        expect(out.tones).toContainEqual(['red', line]);
    });

    it('names the operation of a request of GraphQL beside its names', () => {
        const out = captured();

        terminalStep({ ...PASSED, operationName: 'CreateOrder' }, out);

        expect(out.text()).toContain('✓ POST    Orders › Create (CreateOrder)  201 Created');
        expect(out.tones).toContainEqual(['dim', '(CreateOrder)']);
    });

    it('keeps a line of the console that breaks in its column, its level toned', () => {
        const out = captured();

        terminalStep(
            {
                ...PASSED,
                method: null,
                logs: [
                    { level: 'error', text: 'first\nsecond' },
                    { level: 'warn', notice: 'secret-unreadable', params: { name: 'token' } },
                ],
            },
            out,
        );

        expect(out.text()).toContain(
            '✓         Orders › Create' +
                '  201 Created  12 ms\n' +
                '    ✓ is created\n' +
                '    error first\n          second\n' +
                '    warn  secret-unreadable name=token\n',
        );
        expect(out.tones).toContainEqual(['red', 'error']);
        expect(out.tones).toContainEqual(['yellow', 'warn ']);
    });

    it('hides every secret the run learned', () => {
        const out = captured();

        rememberSessionSecrets([SECRET]);
        terminalStep(
            {
                ...PASSED,
                trail: ['Orders', SECRET],
                logs: [{ level: 'log', text: `token ${SECRET}` }],
            },
            out,
        );

        expect(out.text()).toContain('Orders › [redacted]');
        expect(out.text()).toContain('token [redacted]');
        expect(out.text()).not.toContain(SECRET);
    });
});

describe('a failure told again at the end of a run', () => {
    it('tells why a strict run failed a request no test checked', () => {
        expect(failureText(STRICT_FAILED, captured())).toBe(
            '✗ DELETE  Orders › Delete\n    HTTP 500, no test checked it\n',
        );
    });

    it('keeps the tests that failed and the error, and leaves the rest out', () => {
        const out = captured();
        const step = {
            ...FAILED,
            tests: [{ name: 'answers', passed: true }, ...FAILED.tests],
            logs: [{ level: 'log' as const, text: 'noise' }],
        };

        expect(failureText(step, out)).toBe(
            '✗ GET     Orders › List\n' +
                '    ✗ has items\n      expected 1, got 0\n' +
                '    request-unreachable: connect ECONNREFUSED\n',
        );
    });
});
