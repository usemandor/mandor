import { beforeAll, describe, expect, it } from 'vitest';

import { runScript } from '../../src/engine/run-script.js';
import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';
import {
    answeringLink,
    inputOf,
    linkedOutput,
    okReply,
    type RecordedLink,
} from './guest/support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

const SEND = `mandor.sendRequest({ url: 'https://a.test' })`;

/** A link that answers nothing before the script has sent `count` times. */
function answeringOnce(count: number): RecordedLink {
    const link = answeringLink(() => okReply('pong'));
    const { send, nextAnswer } = link;
    const { promise: sent, resolve: open } = Promise.withResolvers<undefined>();

    link.send = (sendId, payload) => {
        send(sendId, payload);

        if (link.sent.length === count) {
            open(undefined);
        }
    };

    link.nextAnswer = () => sent.then(nextAnswer);

    return link;
}

describe('script-loop, what a run waits on', () => {
    it('takes the answer of a send before a timer that is due much later', async () => {
        const output = await linkedOutput(
            wasm,
            answeringLink(() => okReply('pong')),
            `const id = setTimeout(() => console.log('timer'), 3000);
            const answer = await ${SEND};
            console.log(answer.text());
            clearTimeout(id);`,
        );

        expect(output.logs.map((log) => ('text' in log ? log.text : ''))).toEqual(['pong']);
    });

    it('sends from a timer, after the wait and with the answer', async () => {
        const link = answeringLink(() => okReply('pong'));
        const output = await linkedOutput(
            wasm,
            link,
            `await new Promise((done) => setTimeout(done, 10));
            console.log((await ${SEND}).text());`,
        );

        expect(output.logs.map((log) => ('text' in log ? log.text : ''))).toEqual(['pong']);
        expect(link.sent).toHaveLength(1);
    });

    it('runs a timer that comes due while a send is still open', async () => {
        const link = answeringOnce(2);
        const output = await linkedOutput(
            wasm,
            link,
            `setTimeout(() => { console.log('timer'); ${SEND}; }, 1);
            console.log((await ${SEND}).text());`,
        );

        expect(output.logs.map((log) => ('text' in log ? log.text : ''))).toEqual([
            'timer',
            'pong',
        ]);
    });

    it('stops a timer that never ends, at the limit of the script', async () => {
        const input = inputOf('setTimeout(() => { for (;;) {} }, 1);');
        const result = await runScript(wasm, input, { runMs: 100 });

        expect(result).toMatchObject({ ok: false, fault: 'timeout' });
    });
});
