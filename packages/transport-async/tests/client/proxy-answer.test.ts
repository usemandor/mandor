import { describe, expect, it } from 'vitest';

import { proxyAnswerOf, type Replay } from '../../src/client/proxy-answer.js';

describe('the answer of a proxy that turns a tunnel down', () => {
    it('reads the status, the headers and the body the agent kept', () => {
        const replay: Replay = (socket) => {
            socket.push(Buffer.from('HTTP/1.1 407 Who\r\nA: b\r\n\r\nsin credenciales'));
            socket.push(null);
        };

        expect(proxyAnswerOf([replay])).toBe('HTTP 407 Who\nA: b\n\nsin credenciales');
    });

    it('says nothing when the agent kept nothing', () => {
        expect(proxyAnswerOf([])).toBeUndefined();
    });
});
