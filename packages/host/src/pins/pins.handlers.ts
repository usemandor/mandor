import {
    CHANNELS,
    failure,
    pinSetRequestSchema,
    pinsLoadRequestSchema,
    success,
    type Empty,
    type PinSetRequest,
    type Pins,
    type Result,
} from '@mandor/ipc';
import { inTurn, pinsFile, writePins } from '@mandor/store-fs';

import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { activeOriginRoot } from '../origin/active-origin.js';
import { trackWrite } from '../runtime/write-drain.js';
import { presentPins, storedPins } from './stored-pins.js';

export function registerPinsHandlers(ipc: HandlerIpc): () => void {
    ipc.handle(CHANNELS.pinsLoad, (_event, raw) => loadPins(raw));
    ipc.handle(CHANNELS.pinSet, (_event, raw) => setPin(raw));

    return () => {
        ipc.removeHandler(CHANNELS.pinsLoad);
        ipc.removeHandler(CHANNELS.pinSet);
    };
}

/**
 * What still names something, and nothing else: a pin of what somebody deleted, here or from
 * another machine, is dropped from the file as it is read.
 */
async function loadPins(raw: unknown): Promise<Result<Pins>> {
    const request = pinsLoadRequestSchema.safeParse(raw);
    const root = activeOriginRoot();

    if (!request.success || root === null) {
        return failure('bad-request', 'pins cannot be loaded');
    }

    const { workspaceId } = request.data;

    try {
        return success(
            await inTurn(pinsFile(root, workspaceId), () => presentPins(root, workspaceId)),
        );
    } catch (error) {
        return failure('fs-read', String(error));
    }
}

async function setPin(raw: unknown): Promise<Result<Empty>> {
    const request = pinSetRequestSchema.safeParse(raw);
    const root = activeOriginRoot();

    if (!request.success || root === null) {
        return failure('bad-request', 'the pin cannot be saved');
    }

    try {
        await trackWrite(writePin(root, request.data));

        return success({});
    } catch (error) {
        return failure('fs-write', String(error));
    }
}

/** One file holds every pin of a workspace: two writes that overlap would drop one of them. */
function writePin(root: string, { workspaceId, area, key, pinned }: PinSetRequest): Promise<void> {
    return inTurn(pinsFile(root, workspaceId), async () => {
        const stored = await storedPins(root, workspaceId);
        const others = stored[area].filter((each) => each !== key);

        await writePins(root, workspaceId, {
            ...stored,
            [area]: pinned ? [...others, key] : others,
        });
    });
}
