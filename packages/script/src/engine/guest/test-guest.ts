/**
 * `test(name, body)`: a case with a name. The case counts from the moment it is declared, as one
 * that did not finish, and takes its result when its body ends: a throw, or a promise that is
 * rejected, is a case that failed and never stops the ones after it. A case that was not awaited
 * ends before the run does. Needs `I`, `OUT`, `show` and `follow`.
 */
export const TEST_GUEST = String.raw`
function caseEnded(record, passed, thrown) {
    record.passed = passed;

    if (passed) {
        delete record.message;
    } else {
        record.message = show(thrown);
    }
}

function test(name, body) {
    const record = { name: show(name), passed: false, message: 'The case did not finish' };

    I.push(OUT.tests, record);

    try {
        return follow(
            body(),
            () => caseEnded(record, true),
            (thrown) => caseEnded(record, false, thrown),
        );
    } catch (thrown) {
        caseEnded(record, false, thrown);

        return I.resolve();
    }
}
`;
