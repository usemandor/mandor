import type { ExportedFile, ExportProgress, Result } from '@mandor/ipc';
import { bridge } from '@mandor/shell';

import { exportRunStore } from '../export-run-store.js';

type Send = () => Promise<Result<ExportedFile>>;

/** A write, and what the card is to call it. */
type Followed = {
    name: string;
    /** The card took it: whoever asked has nothing left to wait for. */
    onCarded: () => void;
};

/** Whether the card has a write under way: what main pushes then is that one's. */
export function isExportCarded(): boolean {
    return exportRunStore.getState().run?.stage === 'working';
}

function settle(result: Result<ExportedFile>): void {
    const { ended } = exportRunStore.getState();

    if (!result.ok) {
        ended('failed', result.error.code);

        return;
    }

    ended(result.value.path === null ? 'stopped' : 'finished');
}

/**
 * Sends a write and hands it to the card as soon as main says it has several documents. It
 * answers what main answered while the write is the dialog's, and null once it is the card's,
 * which is told here how it ends: the dialog may be gone by then.
 */
async function follow(send: Send, { name, onCarded }: Followed) {
    const card = { taken: false };

    function hear({ documents }: ExportProgress): void {
        const { begin, told } = exportRunStore.getState();

        if (card.taken) {
            told(documents);

            return;
        }

        if (documents.length > 1) {
            card.taken = true;
            begin(name, documents);
            onCarded();
        }
    }

    const hangUp = isExportCarded() ? undefined : bridge.export.onProgress(hear);

    try {
        const result = await send();

        if (!card.taken) {
            return result;
        }

        settle(result);

        return null;
    } finally {
        hangUp?.();
    }
}

/** A new export. Main forgets a failed one as this starts, so its card goes. */
export function startExport(send: Send, followed: Followed): Promise<Result<ExportedFile> | null> {
    const { clear, run } = exportRunStore.getState();

    if (run?.stage === 'failed') {
        clear();
    }

    return follow(send, followed);
}

/**
 * Writes again what failed. The card has it from the press on, so a second one finds it under way
 * and asks for nothing; however it ends, a refusal included, the card says it.
 */
export async function retryExport(): Promise<void> {
    const { again, run, told } = exportRunStore.getState();

    if (run?.stage !== 'failed') {
        return;
    }

    again();

    const hangUp = bridge.export.onProgress(({ documents }) => {
        told(documents);
    });

    try {
        settle(await bridge.export.retry());
    } finally {
        hangUp();
    }
}
