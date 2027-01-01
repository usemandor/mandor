import { STATUS_CODES } from 'node:http';

import { GRPC_MARK } from '@mandor/schema';

import type { Output, Tone } from '../cli/cli-io.js';
import { grpcStatusText } from './grpc-status-text.js';

/** The tone of a status by its class: the hundreds it falls in. */
const TONES: Partial<Record<number, Tone>> = { 2: 'green', 3: 'cyan', 4: 'yellow', 5: 'red' };

function httpStatusText(status: number, output: Output): string {
    const reason = STATUS_CODES[status];
    const text = reason === undefined ? String(status) : `${String(status)} ${reason}`;

    return output.paint(TONES[Math.floor(status / 100)] ?? 'dim', text);
}

/** What reads the status of each method that does not speak the codes of HTTP. */
const TEXT_OF_METHOD: Partial<Record<string, typeof httpStatusText>> = {
    [GRPC_MARK]: grpcStatusText,
};

/** The status of an answer as a person reads it, `201 Created`, toned by its class; a dash for none. */
export function statusText(
    status: number | null,
    output: Output,
    method: string | null = null,
): string {
    if (status === null) {
        return output.paint('dim', '—');
    }

    return (TEXT_OF_METHOD[method ?? ''] ?? httpStatusText)(status, output);
}
