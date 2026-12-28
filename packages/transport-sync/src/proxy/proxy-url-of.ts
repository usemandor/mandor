import { SyncSendError } from '../send/sync-send-error.js';

/** The user and password of a proxy address, wherever it is written: never shown. */
const CREDENTIALS = /^([a-z][\w+.-]*:\/\/)?.*@/iu;

/** The address of a proxy, parsed; one that names no host fails by its own name. */
export function proxyUrlOf(written: string): URL {
    const url = URL.canParse(written) ? new URL(written) : undefined;

    if (url === undefined || url.hostname === '') {
        const shown = written.replace(CREDENTIALS, '$1');

        throw new SyncSendError('proxy-url', `the proxy URL is not valid: ${shown}`);
    }

    return url;
}
