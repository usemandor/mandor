/**
 * `test(name, body)`: a case with a name. The case counts from the moment it is declared, as one
 * that did not finish, and takes its result when its body ends: a throw, or a promise that is
 * rejected, is a case that failed and never stops the ones after it. A case that was not awaited
 * ends before the run does. A body that takes an argument is handed `done`, as Postman does: the
 * case ends when it is called, and fails with what it is given. Needs `I`, `OUT`, `show`, `display` and
 * `follow`.
 */
export const TEST_GUEST = String.raw`
function caseEnded(record, passed, thrown) {
    record.passed = passed;

    if (passed) {
        delete record.message;
    } else {
        record.message = display(thrown);
    }
}

// The end of a case: what its body returns, or for one that takes done, the call of done.
function endOf(body) {
    if (body.length === 0) {
        return body();
    }

    return new I.Promise((resolve, reject) => {
        const done = (error) => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        };

        follow(body(done), undefined, reject);
    });
}

function unfinishedOf(body) {
    if (typeof body !== 'function') {
        return 'TypeError: mandor.test needs a function as its second argument';
    }

    return body.length === 0 ? 'The case did not finish' : 'done() was never called';
}

function test(name, body) {
    const record = { name: show(name), passed: false, message: unfinishedOf(body) };

    I.push(OUT.tests, record);

    if (typeof body !== 'function') {
        return I.resolve();
    }

    try {
        return follow(
            endOf(body),
            () => caseEnded(record, true),
            (thrown) => caseEnded(record, false, thrown),
        );
    } catch (thrown) {
        caseEnded(record, false, thrown);

        return I.resolve();
    }
}
`;
