/**
 * `sendRequest({ url, method, headers, body })`: a promise for the answer, which main fetches. The
 * guest only builds the text it sends and reads the text main answers with: a failed request
 * rejects with the reason, and an answer is a `response` like the one of `onResponse`. A send nobody awaits is watched like
 * any promise of the script. The way out
 * is held here and removed from the global before the script runs, so the script has no access
 * to it but through this function. Needs `I`, `SEND_NAME`, `sendPayload`, `newResponse` and `watch`.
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

function sendRequest(options) {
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
`;
