import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';

import { rootedHandler, type HandlerIpc } from '@mandor/host';
import {
    CHANNELS,
    bodyFilesCheckRequestSchema,
    bodyFilesForgetRequestSchema,
    bodyFilesPickRequestSchema,
    type BodyFilesPickRequest,
    type Channel,
    type ChosenFile,
} from '@mandor/ipc';
import { forgetLocalFile, grantLocalFile } from '@mandor/store-fs';

import { heldFiles } from './held-files.js';

export type BodyFilesDeps = {
    /** The open dialog of the system, the only way a file of the machine is named. */
    choose: (input: 'file' | 'files') => Promise<readonly string[] | null>;
};

const CHANNEL_LIST: Channel[] = [
    CHANNELS.bodyFilesPick,
    CHANNELS.bodyFilesForget,
    CHANNELS.bodyFilesCheck,
];

/** Where each file is stays on this machine, under the field of the request that chose it. */
async function pick(
    root: string,
    { workspaceId, itemPath, multiple, id }: BodyFilesPickRequest,
    choose: BodyFilesDeps['choose'],
): Promise<{ files: ChosenFile[] }> {
    const chosen = (await choose(multiple ? 'files' : 'file')) ?? [];
    const files: ChosenFile[] = [];

    for (const [turn, path] of (multiple ? chosen : chosen.slice(0, 1)).entries()) {
        const fieldId = turn === 0 && id !== undefined ? id : randomUUID();

        await grantLocalFile(root, { workspaceId, itemPath, id: fieldId, path });
        files.push({ id: fieldId, name: basename(path) });
    }

    return { files };
}

/** The three channels of the files of a body: choose, forget and look for. */
export function registerBodyFilesHandlers(ipc: HandlerIpc, { choose }: BodyFilesDeps): () => void {
    const picked = rootedHandler(bodyFilesPickRequestSchema, (root, input) =>
        pick(root, input, choose),
    );
    const forgotten = rootedHandler(bodyFilesForgetRequestSchema, async (root, input) => {
        await forgetLocalFile(root, input, input.id);

        return {};
    });
    const checked = rootedHandler(bodyFilesCheckRequestSchema, (root, input) =>
        heldFiles(root, input, input),
    );

    ipc.handle(CHANNELS.bodyFilesPick, (_event, raw) => picked(raw));
    ipc.handle(CHANNELS.bodyFilesForget, (_event, raw) => forgotten(raw));
    ipc.handle(CHANNELS.bodyFilesCheck, (_event, raw) => checked(raw));

    return () => {
        CHANNEL_LIST.forEach((channel) => {
            ipc.removeHandler(channel);
        });
    };
}
