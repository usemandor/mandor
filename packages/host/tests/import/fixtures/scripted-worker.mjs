import { parentPort } from 'node:worker_threads';

/**
 * A worker of an import that does what the format id of the request says, so the side of main
 * is tested against every way a worker can end without a parser of the app.
 */
const SCRIPTS = {
    answers: (request) => {
        parentPort.postMessage({ kind: 'read', read: { name: request.scope, resources: [] } });
    },
    refuses: () => {
        parentPort.postMessage({ kind: 'refused', problems: ['not a document', 'no version'] });
    },
    newer: () => {
        parentPort.postMessage({ kind: 'newer', found: 3, supported: 2, file: 'workspace-file' });
    },
    'other-app': () => {
        parentPort.postMessage({ kind: 'other-app', found: 'async', expected: 'sync' });
    },
    fails: () => {
        parentPort.postMessage({ kind: 'failed', message: 'the parser broke' });
    },
    hangs: () => {
        let turns = 0;

        while (turns >= 0) {
            turns += 1;
        }
    },
    // Blocks of eight megabytes, well under the ceiling: one block past the whole of it is no
    // faster way, because V8 aborts the process that holds the worker.
    swells: () => {
        const kept = [];

        while (kept.length >= 0) {
            kept.push(new Array(1_000_000).fill(kept.length));
        }
    },
    quits: () => {
        process.exit(0);
    },
};

parentPort.once('message', (request) => {
    SCRIPTS[request.formatId](request);
});
