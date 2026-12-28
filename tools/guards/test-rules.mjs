/**
 * The ways a suite stays green while it checks less than it says. Each one is a line that is cheap
 * to write and invisible in a passing run: a test that runs alone, one left out with no reason, a
 * wait on the clock that is slow on a fast machine and flaky on a slow one, a file no runner reads.
 * The testing skill says every one of them in prose; a gate reads it on every push.
 */

import { clockWaitLines } from './clock-waits.mjs';

const FOCUSED = /\b(?:describe|it|suite|test)\.only\(/u;
const SKIPPED =
    /\b(?:describe|it|suite|test)\.(?:fails|fixme|runIf|skip|skipIf|todo)\(|\bx(?:describe|it)\(/u;
const PAUSED = /\bwaitForTimeout\(/u;
const BRIDGE_MOCK = /\bvi\.(?:doMock|mock)\(\s*['"][^'"]*(?:bridge|@mandor\/ipc)/u;
const SHAPED = /^\s*(?:describe|it|test)(?:\.\w+)*\(/mu;
const GIVES_UP = /\brm(?:Sync)?\((?!.*\bmaxRetries: ).*\brecursive: true\b/u;
const RUNTIME_EXPECT = /\bexpect(?:\.\w+)*\(/u;

/** The lines of a file, from zero, that the pattern is written on. */
function linesWith(pattern) {
    return (file) =>
        file.text.split('\n').flatMap((line, index) => (pattern.test(line) ? [index] : []));
}

const LINE_RULES = [
    {
        found: linesWith(FOCUSED),
        policy: null,
        says: 'runs alone: every other test of its run is left out, and the run is still green.',
    },
    {
        found: linesWith(SKIPPED),
        policy: 'skip-policy',
        says:
            'is left out of the run with no reason written, and a test that never runs passes for good. ' +
            'Write why on the line above: `// skip-policy: <reason>`.',
    },
    {
        found: (file) => [...linesWith(PAUSED)(file), ...clockWaitLines(file)],
        policy: 'timing-policy',
        says:
            'waits by the clock: slow where the machine is fast, flaky where it is slow. Wait for the ' +
            'condition; if time is what is tested, say why on the line above: `// timing-policy: <reason>`.',
    },
    {
        found: linesWith(GIVES_UP),
        policy: null,
        says:
            'clears a folder at the first try: Windows holds a file a moment after its last reader ' +
            'closed it, and the test fails for its clean-up. Pass `maxRetries: 10`.',
    },
];

/**
 * A policy is written on the line itself or in the comment right above it, with a reason after
 * the colon. The comment may run over several lines; a line of code ends it.
 */
function excused(lines, index, policy) {
    const said = new RegExp(`// ${policy}: \\S`, 'u');

    if (said.test(lines[index] ?? '')) {
        return true;
    }

    for (let above = index - 1; above >= 0 && /^\s*\/\//u.test(lines[above] ?? ''); above -= 1) {
        if (said.test(lines[above] ?? '')) {
            return true;
        }
    }

    return false;
}

function lineProblems(file) {
    const lines = file.text.split('\n');

    return LINE_RULES.flatMap((rule) =>
        rule
            .found(file)
            .filter((index) => rule.policy === null || !excused(lines, index, rule.policy))
            .map((index) => `${file.path}:${String(index + 1)}: ${rule.says}`),
    );
}

function fileProblems(file) {
    const problems = [];

    if (file.runner === null && SHAPED.test(file.text)) {
        problems.push(
            `${file.path}: reads like a test and no runner picks it up, so it never runs. Move it ` +
                'where the runner of its package looks, with the extension it expects.',
        );
    }

    if (file.runner === 'dom' && BRIDGE_MOCK.test(file.text)) {
        problems.push(
            `${file.path}: replaces the bridge in the window, where the setup installs one double ` +
                'for every file. Spy on that double with `vi.spyOn`.',
        );
    }

    if (file.runner === 'types' && RUNTIME_EXPECT.test(file.text)) {
        problems.push(
            `${file.path}: asserts at run time in a file only the compiler reads, so the assertion ` +
                'is never evaluated. Move it to the `.test` file beside it.',
        );
    }

    return problems;
}

/** @param {readonly import('./test-files.mjs').TestFile[]} files */
export function testRuleProblems(files) {
    return files.flatMap((file) => [...fileProblems(file), ...lineProblems(file)]);
}
