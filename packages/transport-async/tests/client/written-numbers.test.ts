import { describe, expect, it } from 'vitest';

import { keepWrittenNumbers, writtenNumberOf } from '../../src/client/written-numbers.js';

/** What the parser behind a decoder is handed for a frame. */
function handed(frame: string): string {
    const frames: unknown[] = [];
    const decoder = {
        add: (chunk: unknown) => {
            frames.push(chunk);
        },
    };

    keepWrittenNumbers({ decoder });
    decoder.add(frame);

    return String(frames[0]);
}

describe('a frame with no packet type before its JSON', () => {
    it('keeps its numbers from the first character', () => {
        const [number] = JSON.parse(handed('[1.0]')) as unknown[];

        expect(writtenNumberOf(number)).toBe('1.0');
    });
});
