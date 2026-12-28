import { mkdir } from 'node:fs/promises';

import { hiddenBody, redactedText, redactMessage } from '@mandor/runner';
import type { HistoryEntry, HttpResponse } from '@mandor/schema';
import { atomicWrite, historyDir, historyEntryFile, historyFileName } from '@mandor/store-fs';

function readableResponse(response: HttpResponse): HttpResponse {
    return { ...response, ...hiddenBody(response, redactedText) };
}

/**
 * The entry with the secrets of its bodies hidden in the text they read as: in UTF-16 or Latin-1
 * no search of what crossed finds them.
 */
function readable(entry: HistoryEntry): HistoryEntry {
    const request = { ...entry.request, ...hiddenBody(entry.request, redactedText) };
    const { outcome } = entry;

    if (outcome.kind === 'response') {
        const response = readableResponse(outcome.response);

        return { ...entry, request, outcome: { ...outcome, response } };
    }

    if (outcome.response === undefined) {
        return { ...entry, request };
    }

    const response = readableResponse(outcome.response);

    return { ...entry, request, outcome: { ...outcome, response } };
}

/**
 * Writes the entry of one send, one file per send. It is a border of the process: what is in
 * the entry is text of the session, so it leaves redacted, like every line of a recording.
 */
export async function recordHistory(root: string, entry: HistoryEntry): Promise<void> {
    const name = historyFileName(entry.sentAt, entry.id);
    const file = historyEntryFile(root, entry.workspaceId, name);

    await mkdir(historyDir(root, entry.workspaceId), { recursive: true });
    await atomicWrite(file, JSON.stringify(redactMessage(readable(entry)), null, 2));
}
