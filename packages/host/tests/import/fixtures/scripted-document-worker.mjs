import { getHeapStatistics } from 'node:v8';
import { threadId, workerData } from 'node:worker_threads';

/**
 * A worker of documents that does what the name of the text says, so the pool of main is tested
 * against every way a worker can end without a parser of the app.
 */
const { documents } = workerData;

function answer(reply) {
    documents.postMessage(reply);
}

const SCRIPTS = {
    ceiling: (name) => {
        const mebibytes = getHeapStatistics().heap_size_limit / (1024 * 1024);

        answer({ kind: 'read', format: name, read: { name: String(mebibytes), resources: [] } });
    },
    faulty: () => {
        answer({
            kind: 'unreadable',
            problem: { code: 'failed', detail: 'TypeError' },
            fault: 'TypeError\n    at parse',
        });
    },
    hangs: () => {
        let turns = 0;

        while (turns >= 0) {
            turns += 1;
        }
    },
    swells: () => {
        const kept = [];

        while (kept.length >= 0) {
            kept.push(new Array(1_000_000).fill(kept.length));
        }
    },
    limits: (name, limits) => {
        answer({
            kind: 'read',
            format: name,
            read: { name: JSON.stringify(limits), resources: [] },
        });
    },
    quits: () => {
        process.exit(0);
    },
    throws: () => {
        throw new Error('broke');
    },
    leaves: (name) => {
        read(name);
        process.exit(0);
    },
    // Breaks when told, not on its own: the answer and the failure travel apart, and one sent
    // right behind the other could arrive first.
    'breaks later': (name) => {
        const told = new BroadcastChannel('scripted-document-worker');

        told.onmessage = () => {
            told.close();
            throw new Error('late');
        };

        read(name);
    },
};

/** Any other name is read, by saying which thread read it. */
function read(name) {
    answer({ kind: 'read', format: name, read: { name: String(threadId), resources: [] } });
}

documents.on('message', ({ source, limits }) => {
    (SCRIPTS[source.name] ?? read)(source.name, limits);
});
