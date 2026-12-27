import { describe, expect, it } from 'vitest';

import type { EventNote } from '../../src/socket/event-note.js';
import { newMessageScriptQueue } from '../../src/socket/message-script-queue.js';

describe('a queue with nothing to say', () => {
    it('says nothing for a run that says nothing', async () => {
        const notes: EventNote[] = [];
        const queue = newMessageScriptQueue({
            run: () => Promise.resolve(undefined),
            say: (note) => notes.push(note),
        });

        queue.push('echo', { data: 'a' });
        await queue.idle('echo');
        queue.close('echo');

        expect(notes).toEqual([]);
    });

    it('takes the close of a connection that queued nothing', async () => {
        const notes: EventNote[] = [];
        const queue = newMessageScriptQueue({
            run: () => Promise.resolve(undefined),
            say: (note) => notes.push(note),
        });

        queue.close('never');

        await expect(queue.idle('never')).resolves.toBeUndefined();
        expect(notes).toEqual([]);
    });
});
