import { PassThrough } from 'node:stream';

import { MqttClient as Library } from 'mqtt';
import { describe, expect, it } from 'vitest';

import { MqttSessionMemory } from '../../src/mqtt/mqtt-session-memory.js';

/** A client of the library that never dials: what it keeps of a session is its own. */
function freshClient(): Library {
    return new Library(() => new PassThrough(), { manualConnect: true });
}

describe('what a session keeps for its next line', () => {
    it('hands the next client what was received while the broker keeps the session', () => {
        const memory = new MqttSessionMemory();
        const [first, second, third] = [freshClient(), freshClient(), freshClient()];
        const taken = first.incomingStore;
        const fresh = third.incomingStore;

        memory.resume(first, false);
        memory.resume(second, true);

        expect(second.incomingStore).toBe(taken);
        expect(second.messageIdProvider).toBe(memory.ids);

        memory.resume(third, false);

        expect(third.incomingStore).toBe(fresh);
    });

    it('forgets the ids in use when the broker kept no session', () => {
        const memory = new MqttSessionMemory();
        const client = freshClient();

        memory.resume(client, false);

        const next = memory.ids.allocate() + 1;

        memory.ids.hold(next);
        memory.resume(client, false);

        expect(memory.ids.allocate()).toBe(next);
    });
});
