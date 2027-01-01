import { describe, expect, it } from 'vitest';

import { connectionWords } from '../../src/call/connection-words.js';

function wrapped(last: string, note = ''): string {
    return `No connection established. Last error: ${last}. Resolution note: ${note}`;
}

describe('connectionWords', () => {
    it.each([
        ['Error: connect ECONNREFUSED 127.0.0.1:1', 'connect ECONNREFUSED 127.0.0.1:1'],
        [
            'Failed to connect (2027-01-01T06:25:39.457Z)',
            'The connection was closed before any HTTP/2',
        ],
        ['Error: Protocol error', 'What answered does not speak HTTP/2'],
    ])('keeps the cause of %o', (last, cause) => {
        expect(connectionWords(wrapped(last))).toBe(cause);
    });

    it.each(['null', 'undefined'])('gives the note of the resolver when %s was tried', (last) => {
        expect(connectionWords(wrapped(last, 'no such name'))).toBe('no such name');
    });

    it('leaves any other words as they are', () => {
        expect(connectionWords('Deadline exceeded')).toBe('Deadline exceeded');
    });
});
