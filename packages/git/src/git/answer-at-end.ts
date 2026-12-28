import { Buffer } from 'node:buffer';

/**
 * simple-git waits 50 ms more before it answers for a git that printed nothing, in case its text
 * is still on the way, and most writes print nothing: `add`, `rm -q`, `config` with a value,
 * `update-index`. Once both streams ended nothing is on the way, and an empty chunk tells it so.
 * A stream something keeps open never ends, so the wait stays for that one.
 *
 * The chunk goes to stdout: simple-git reads a failed git with any chunk on stderr as an error,
 * and `config --get` of a setting nobody made fails with nothing to say and is no error.
 */
export function answerAtEnd(
    _command: string,
    stdout: NodeJS.ReadableStream,
    stderr: NodeJS.ReadableStream,
): void {
    let open = 2;

    function ended(): void {
        open -= 1;

        if (open === 0) {
            stdout.emit('data', Buffer.alloc(0));
        }
    }

    stdout.once('end', ended);
    stderr.once('end', ended);
}
