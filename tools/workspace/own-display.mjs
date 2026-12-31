import { spawn } from 'node:child_process';
import { once } from 'node:events';

/** The size `xvfb-run` gives its screen; the third pipe is where the server says its number. */
const XVFB = {
    command: 'Xvfb',
    args: ['-displayfd', '3', '-screen', '0', '1280x1024x24', '-nolisten', 'tcp'],
};

/** The number the server took, or `null` where the machine has no such server. */
async function numberOf(server) {
    const failed = new Promise((resolve, reject) => {
        server.once('error', (error) => {
            if (error.code === 'ENOENT') {
                resolve(null);
            } else {
                reject(error);
            }
        });
        server.once('exit', (code) => {
            reject(new Error(`the display ended with ${String(code)} before it opened`));
        });
    });
    const said = once(server.stdio[3], 'data').then(([line]) => String(line).trim());

    return Promise.race([failed, said]);
}

/**
 * A screen for one app alone, on Linux: `env` names it and `close` ends it. Two apps on one
 * screen share its pointer and its focus, and the window of one opening or closing tells the
 * other that the pointer left it: what a test had under its pointer is gone with no move of its
 * own. Nothing elsewhere, nor on a Linux with no `Xvfb`: the app opens on the screen there is.
 */
export async function ownDisplay(platform = process.platform, { args, command } = XVFB) {
    if (platform !== 'linux') {
        return { env: {}, close: () => undefined };
    }

    const server = spawn(command, args, { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
    const number = await numberOf(server);

    if (number === null) {
        return { env: {}, close: () => undefined };
    }

    return {
        env: { DISPLAY: `:${number}` },
        close: () => {
            server.kill();
        },
    };
}
