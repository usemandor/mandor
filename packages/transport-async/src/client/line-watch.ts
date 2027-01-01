import {
    beatenLine,
    startKeepalive,
    type KeepaliveSettings,
    type KeepaliveSocket,
} from './keepalive-watchdog.js';
import { LineCheck, pingedLine } from './line-check.js';

type PingedSocket = Omit<KeepaliveSocket, 'received'> & {
    once(event: 'pong', listener: () => void): unknown;
};

/**
 * The two ways a websocket is found dead with nobody hanging up: its heartbeat, while it runs,
 * and the one question of a check.
 */
export class LineWatch {
    private stopKeepalive: (() => void) | undefined;
    private readonly lineCheck = new LineCheck();

    constructor(private readonly onDead: () => void) {}

    beat(socket: PingedSocket, received: () => number, settings: KeepaliveSettings): void {
        this.stopKeepalive = startKeepalive(beatenLine(socket, received), settings, this.onDead);
    }

    ask(socket: PingedSocket, received: () => number, timeoutMs: number | undefined): void {
        this.lineCheck.ask(pingedLine(socket, received), timeoutMs, this.onDead);
    }

    stop(): void {
        this.lineCheck.cancel();
        this.stopKeepalive?.();
        this.stopKeepalive = undefined;
    }
}
