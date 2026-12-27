import { addAbortSignal, type Readable } from 'node:stream';

/**
 * The lines of a stream of text as they come, with no more held than the line in hand, so a file
 * of any length costs the same. Cut by the signal, it ends with its reason.
 */
export async function* linesOf(input: Readable, signal: AbortSignal): AsyncGenerator<string> {
    let held = '';

    input.setEncoding('utf8');

    for await (const chunk of addAbortSignal(signal, input)) {
        const text = String(chunk);

        // A long line comes in many pieces: they are joined until one of them ends it.
        if (!text.includes('\n')) {
            held += text;

            continue;
        }

        const lines = `${held}${text}`.split('\n');

        held = lines.pop() ?? '';
        yield* lines;
    }

    if (held !== '') {
        yield held;
    }
}
