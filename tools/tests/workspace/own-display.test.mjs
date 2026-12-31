// The screen each app of a window test opens on. The server is a stand-in that says its number as
// `Xvfb -displayfd 3` does: the node tests run on machines that have none.
import { once } from 'node:events';
import { createServer } from 'node:net';

import { describe, expect, it } from 'vitest';

import { ownDisplay } from '../../workspace/own-display.mjs';

/** A server that runs `source` in a process of its own. */
function serverOf(source) {
    return { command: process.execPath, args: ['-e', source] };
}

describe('the screen of an app under test', () => {
    it('is the one the server says it took', async () => {
        const display = await ownDisplay(
            'linux',
            serverOf('require("fs").writeSync(3, "7\\n"); setInterval(() => {}, 1000);'),
        );

        expect(display.env).toEqual({ DISPLAY: ':7' });

        display.close();
    });

    it('ends with the app', async () => {
        const listener = createServer().listen(0, '127.0.0.1');

        await once(listener, 'listening');

        const heard = once(listener, 'connection');
        const { port } = listener.address();
        const display = await ownDisplay(
            'linux',
            serverOf(
                `require("net").connect(${String(port)}, "127.0.0.1", () => { require("fs").writeSync(3, "7"); });`,
            ),
        );
        const [socket] = await heard;
        const gone = new Promise((resolve) => {
            socket
                .on('error', () => undefined)
                .once('close', () => {
                    resolve('gone');
                });
        });

        display.close();

        expect(await gone).toBe('gone');

        listener.close();
    });

    it('is the one there is where no server is installed, and off Linux', async () => {
        const missing = { command: 'no-such-display-server', args: [] };

        expect((await ownDisplay('linux', missing)).env).toEqual({});
        expect((await ownDisplay('win32', missing)).env).toEqual({});
    });

    it('fails when the server ends without a number', async () => {
        await expect(ownDisplay('linux', serverOf('process.exit(3);'))).rejects.toThrow(
            'the display ended with 3 before it opened',
        );
    });
});
