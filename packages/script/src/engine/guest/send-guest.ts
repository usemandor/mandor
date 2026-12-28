/**
 * `sendRequest({ url, method, headers, body })`: a promise for the answer, which main fetches. The
 * guest only builds the text it sends and reads the text main answers with: a failed request
 * rejects with the reason, and an answer is a `response` like the one of `onResponse`. A callback
 * is called as Postman calls it, `(error, response)`, and the promise then ends when it does. A
 * send nobody awaits is watched like any promise of the script. The way out
 * is held here and removed from the global before the script runs, so the script has no access
 * to it but through this function. Needs `I`, `SEND_NAME`, `sendPayload`, `newResponse`, `follow` and `watch`.
 */
export const SEND_GUEST = String.raw`
const HOST_SEND = globalThis[SEND_NAME];

delete globalThis[SEND_NAME];

function answerOf(reply) {
    const answer = I.parse(reply);

    if (!answer.ok) {
        throw new I.Error(answer.message);
    }

    return newResponse(answer);
}

function sendNow(options) {
    return watch(new I.Promise((resolve, reject) => {
        try {
            if (HOST_SEND === undefined) {
                throw new I.Error('sendRequest is not available here');
            }

            I.then(
                HOST_SEND(sendPayload(options)),
                (reply) => {
                    try {
                        resolve(answerOf(reply));
                    } catch (thrown) {
                        reject(thrown);
                    }
                },
                reject,
            );
        } catch (thrown) {
            reject(thrown);
        }
    }));
}

function sendRequest(options, callback) {
    const sent = sendNow(options);

    if (typeof callback !== 'function') {
        return sent;
    }

    const called = (response) => follow(I.resolve(callback(null, response)), () => response);

    return watch(follow(sent, called, (error) => callback(error)));
}
`;
