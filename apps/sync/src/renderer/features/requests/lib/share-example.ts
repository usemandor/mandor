import { exampleItemOf, examplePartsOf, loadCollection } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { type FiledResponse, fileResponse, openFiled } from '@mandor/models';
import { exampleKeys, examplesApart, type RequestExample } from '@mandor/schema';
import { bridge, closeTabsOf, selectOpenResources, shellStore } from '@mandor/shell';

import { drawRow } from './draw-examples.js';
import { saveExample } from './example-draft-write.js';
import { exampleOnDisk } from './example-on-disk.js';
import { answerOfExample } from './settle-shared.js';
import { inExampleTurn, type ExampleWriter } from './write-example-parts.js';

/**
 * What sharing came to: nothing to tell, an example that may not be shared, a refusal, or a
 * refusal that left behind the response it had made.
 */
export type Shared = { kind: 'done' } | { kind: 'changesRequest' } | RefusedShare | LeftShare;
type RefusedShare = { kind: 'refused'; code: ErrorCode };
type LeftShare = { kind: 'left'; name: string };

const DONE: Shared = { kind: 'done' };

function refused(code: ErrorCode | null): Shared {
    return code === null ? DONE : { kind: 'refused', code };
}

type Target = { item: string; key: string; workspaceId: string; resource: string };

/** Puts the call of the response where the example was. */
function calledAt(examples: RequestExample[], key: string, name: string): RequestExample[] {
    const index = exampleKeys(examples).indexOf(key);

    return examplesApart(examples).map((each, at) =>
        at === index ? { ...each, $ref: name, name } : each,
    );
}

/** A tab that showed the example goes on showing its answer, now in the tab of the response. */
function followTab({ resource, workspaceId }: Target, filed: FiledResponse): void {
    if (selectOpenResources(shellStore.getState()).includes(resource)) {
        closeTabsOf(resource);
        openFiled(filed, workspaceId);
    }
}

/** Has the request call the response just made; one that cannot takes it back. */
async function callInstead(
    target: Target,
    write: ExampleWriter,
    filed: FiledResponse,
): Promise<Shared> {
    const { workspaceId } = target;
    const { name } = filed;
    const written = await write(target.item, (disk) => ({
        examples: calledAt(disk.examples, target.key, name),
    }));

    if (!written.written) {
        const taken = await bridge.response.delete({ workspaceId, name });

        await loadCollection(workspaceId);

        return taken.ok ? refused(written.code) : { kind: 'left', name };
    }

    followTab(target, filed);

    return DONE;
}

async function shareInTurn(target: Target, write: ExampleWriter): Promise<Shared> {
    const found = await exampleOnDisk(target.item, target.key);

    if ('code' in found) {
        return refused(found.code);
    }

    const { example } = found;

    if (example === undefined || example.$ref !== undefined) {
        return example === undefined ? refused('not-found') : DONE;
    }

    // A shared response says an answer and nothing of the request that gets it.
    if (example.request !== undefined) {
        return { kind: 'changesRequest' };
    }

    const { workspaceId } = target;
    const filed = fileResponse(workspaceId, example.name, { answer: answerOfExample(example) });

    // The tree says why disk refused it.
    drawRow(target.item, target.key, { name: filed.name, shared: true });

    if (!(await filed.made)) {
        await loadCollection(workspaceId);

        return DONE;
    }

    return callInstead(target, write, filed);
}

/**
 * Moves the answer of an example to a shared response, which the request calls in its place.
 * What was typed in the example and not saved goes with it.
 */
export async function shareExample(resource: string): Promise<Shared> {
    const parts = examplePartsOf(resource);
    const item = exampleItemOf(resource);

    if (parts === null || item === null) {
        return DONE;
    }

    const unsaved = await saveExample(resource);

    if (unsaved !== null) {
        return refused(unsaved);
    }

    const target = { item, key: parts.key, resource, workspaceId: parts.workspaceId };

    return inExampleTurn([item], (write) => shareInTurn(target, write));
}
