import { CHANNELS, success } from '@mandor/ipc';
import { REDACTED } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { forgetSessionSecrets, rememberSessionSecrets } from '@mandor/runner';

import { redactedIpc } from '../../src/ipc/redacted-ipc.js';
import { spyIpc } from '../../src/testing/handler-harness.js';

beforeEach(() => {
    rememberSessionSecrets(['tok_abcdefgh']);
});

afterEach(() => {
    forgetSessionSecrets();
});

describe('the answers a channel gives back', () => {
    it('hides a secret value inside the answer before it is serialized', async () => {
        const ipc = spyIpc();

        redactedIpc(ipc).handle(CHANNELS.historyList, () =>
            Promise.resolve(success([{ url: 'wss://example.test/?key=tok_abcdefgh' }])),
        );

        await expect(ipc.call(CHANNELS.historyList)).resolves.toEqual(
            success([{ url: `wss://example.test/?key=${REDACTED}` }]),
        );
    });

    /**
     * What the window edits and saves back, where a marker in place of a value would be written
     * over what the user had typed; and the reveal, which gives the value asked for by name.
     */
    it.each([
        CHANNELS.authRead,
        CHANNELS.codegenFromCurl,
        CHANNELS.collectionChain,
        CHANNELS.collectionCreate,
        CHANNELS.collectionReadItem,
        CHANNELS.collectionTree,
        CHANNELS.conflictList,
        CHANNELS.conflictRead,
        CHANNELS.connectionCreate,
        CHANNELS.connectionList,
        CHANNELS.connectionUpdate,
        CHANNELS.cookiesList,
        CHANNELS.docList,
        CHANNELS.docRead,
        CHANNELS.docRevert,
        CHANNELS.environmentCreate,
        CHANNELS.environmentList,
        CHANNELS.environmentUpdate,
        CHANNELS.globalsRead,
        CHANNELS.globalsWrite,
        CHANNELS.networkRead,
        CHANNELS.savedGraphqlSchemaImport,
        CHANNELS.savedGraphqlSchemaList,
        CHANNELS.savedGraphqlSchemaRead,
        CHANNELS.secretReveal,
        CHANNELS.sessionLoad,
    ])('hands back the answer of %s as it is', async (channel) => {
        const ipc = spyIpc();
        const answer = success([{ url: 'wss://example.test/?key=tok_abcdefgh' }]);

        redactedIpc(ipc).handle(channel, () => Promise.resolve(answer));

        await expect(ipc.call(channel)).resolves.toEqual(answer);
    });

    /** A snippet is made to be copied elsewhere: what it spells out stays covered. */
    it('covers the snippet of a request', async () => {
        const ipc = spyIpc();

        redactedIpc(ipc).handle(CHANNELS.codegenSnippet, () =>
            Promise.resolve(success({ code: 'curl -H tok_abcdefgh' })),
        );

        await expect(ipc.call(CHANNELS.codegenSnippet)).resolves.toEqual(
            success({ code: `curl -H ${REDACTED}` }),
        );
    });

    it('takes a handler out through the same door it put it in', () => {
        const ipc = spyIpc();
        const redacting = redactedIpc(ipc);

        redacting.handle(CHANNELS.connectionList, () => Promise.resolve(success([])));
        redacting.removeHandler(CHANNELS.connectionList);

        expect(ipc.registered()).toEqual([]);
    });
});
