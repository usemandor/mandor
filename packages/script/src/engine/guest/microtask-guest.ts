/** `queueMicrotask`: a job like that of a promise; what it throws ends the script. Needs `I` and `abort`. */
export const MICROTASK_GUEST = String.raw`
function queueMicrotask(callback) {
    if (typeof callback !== 'function') {
        throw new I.TypeError('The "callback" argument must be of type function');
    }

    I.then(I.resolve(), () => {
        try {
            callback();
        } catch (thrown) {
            abort(thrown);
        }
    });
}
`;
