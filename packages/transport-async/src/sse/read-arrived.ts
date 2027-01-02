import { finished, PassThrough, type Readable, type Transform } from 'node:stream';

/** What hears a body: each piece as it can be read, then once how it stopped. */
export type ArrivedListener = {
    data: (chunk: Buffer) => void;
    /** `line` is what cut the body on its way, `coding` what kept it from being decoded. */
    end: (line: Error | undefined, coding: Error | undefined) => void;
};

/** Each stage feeds the next; one that fails ends the next one, which still gives what it holds. */
function chain(stages: readonly Transform[], fail: (error: Error) => void): void {
    stages.forEach((stage, at) => {
        const next = stages[at + 1];

        stage.on('error', (error) => {
            fail(error);
            next?.end();
        });

        if (next !== undefined) {
            stage.pipe(next);
        }
    });
}

/** What the body still held when its line broke: a stream in error no longer hands it over. */
function drain(wire: Readable, head: Transform): void {
    for (let chunk = wire.read() as Buffer | null; chunk !== null; chunk = wire.read() as Buffer) {
        // A stage that already failed is destroyed, and drops what is written to it without a word.
        head.write(chunk);
    }

    head.end();
}

/**
 * Reads a body through the transforms that undo its coding, none for a plain one. The end is told
 * after everything that arrived has been heard: a decoder torn down with the line would take with
 * it the last events the server sent.
 */
export function readArrived(
    wire: Readable,
    decoders: readonly Transform[],
    heard: ArrivedListener,
): void {
    const head = decoders[0] ?? new PassThrough();
    const stages = [head, ...decoders.slice(1)];
    const outlet = decoders.at(-1) ?? head;
    let line: Error | undefined;
    let coding: Error | undefined;

    chain(stages, (error) => {
        coding ??= error;
    });
    outlet.on('data', heard.data);
    finished(outlet, () => {
        heard.end(line, coding);
    });
    // Watched before it is piped: a body that broke already is drained before anything reads it.
    finished(wire, (error) => {
        if (error !== null && error !== undefined) {
            line = error;
            drain(wire, head);
        }
    });
    wire.pipe(head);
}
