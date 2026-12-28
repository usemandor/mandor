import type { BridgeKit } from '@mandor/host/bridge-kit';
import {
    CHANNELS,
    bodyFilesCheckResultSchema,
    bodyFilesForgetResultSchema,
    bodyFilesPickResultSchema,
    type BodyFilesArea,
} from '@mandor/ipc';

/** The files of the file fields: chosen, forgotten and looked for. */
export function createBodyFilesBridge({ call }: BridgeKit): BodyFilesArea {
    return {
        pick: (input) => call(CHANNELS.bodyFilesPick, bodyFilesPickResultSchema, input),
        forget: (input) => call(CHANNELS.bodyFilesForget, bodyFilesForgetResultSchema, input),
        check: (input) => call(CHANNELS.bodyFilesCheck, bodyFilesCheckResultSchema, input),
    };
}
