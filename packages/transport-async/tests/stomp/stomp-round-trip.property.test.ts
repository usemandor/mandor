import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { encodeStompFrame } from '../../src/stomp/encode-stomp-frame.js';
import { StompDecoder } from '../../src/stomp/stomp-decoder.js';
import type { StompFrame } from '../../src/stomp/stomp-frame.js';
import { STOMP_VERSIONS, type StompVersion } from '../../src/stomp/stomp-version.js';

/** What a header name and value can hold in each version. */
const NAMES: Record<StompVersion, RegExp> = {
    '1.0': /^[^\n\0:]+$/u,
    '1.1': /^[^\0]+$/u,
    '1.2': /^[^\0]+$/u,
};

const VALUES: Record<StompVersion, RegExp> = {
    '1.0': /^[^\n\0]*$/u,
    '1.1': /^[^\0]*$/u,
    '1.2': /^[^\0]*$/u,
};

const piece = fc.oneof(
    fc.string({ unit: 'binary', maxLength: 6 }),
    fc.constantFrom('\n', '\r', ':', '\\', '\\n', ' ', 'año', '€', 'content-length'),
);

const text = fc.array(piece, { maxLength: 4 }).map((pieces) => pieces.join(''));

function frameOf(version: StompVersion): fc.Arbitrary<StompFrame> {
    const name = text.filter((each) => NAMES[version].test(each) && each !== 'content-length');
    const value = text.filter((each) => VALUES[version].test(each));

    return fc.record({
        command: fc.constantFrom('SEND', 'MESSAGE', 'ERROR'),
        headers: fc.array(fc.tuple(name, value), { maxLength: 4 }),
        body: fc.uint8Array({ maxLength: 40 }),
    });
}

function read(version: StompVersion, bytes: Uint8Array, cuts: number[]): StompFrame[] {
    const decoder = new StompDecoder(100_000);
    const frames: StompFrame[] = [];
    let from = 0;

    for (const to of [...cuts.toSorted((a, b) => a - b), bytes.length]) {
        decoder.push(bytes.subarray(from, to));
        from = to;

        for (
            let frame = decoder.next(version);
            frame !== undefined;
            frame = decoder.next(version)
        ) {
            frames.push(frame);
        }
    }

    return frames;
}

function plain({ command, headers, body }: StompFrame): unknown {
    const rest = headers.filter(([name]) => name !== 'content-length');

    return { command, headers: rest, body: [...body] };
}

describe('frames written and read back', () => {
    it.each(STOMP_VERSIONS)(
        'comes back the same in %s however the bytes are cut',
        async (version) => {
            const sent = fc.array(frameOf(version), { minLength: 1, maxLength: 3 });
            const beats = fc.constantFrom('', '\n', '\n\n');

            await fc.assert(
                fc.property(sent, beats, fc.array(fc.nat(400)), (frames, beat, cuts) => {
                    const bytes = Buffer.concat(
                        frames.flatMap((frame) => [
                            Buffer.from(beat),
                            encodeStompFrame(frame, version),
                        ]),
                    );
                    const inside = cuts.map((cut) => cut % (bytes.length + 1));

                    expect(read(version, bytes, inside).map(plain)).toEqual(frames.map(plain));
                }),
                { numRuns: 300 },
            );
        },
    );
});
