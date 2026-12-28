import { composeScope } from '@mandor/vars';

import { signingText, type SigningText } from '../../src/engine/signed-text.js';

/** The secrets of a run, each with its value or with none on this machine. */
export function textOf(keys: Record<string, string | null>): SigningText {
    const held = Object.entries(keys).filter((one): one is [string, string] => one[1] !== null);
    const environment = {
        name: 'environment' as const,
        values: Object.fromEntries(held),
        secret: held.map(([name]) => name),
    };

    return signingText([environment], Object.keys(keys));
}

/** Every level of a send, with values that nest others, a secret and a loop. */
export const SENT = composeScope({
    script: { set: 'by-script', nests: '{{apiSecret}}' },
    handed: { handed: 'h' },
    environment: {
        host: 'a.test',
        url: 'https://{{host}}/{{apiSecret}}',
        apiSecret: 'ñandú',
        a: '{{b}}',
        b: '{{a}}',
    },
    secret: ['apiSecret'],
    globals: { host: 'other.test', shared: 'g-{{host}}' },
});
