import type { CodegenSnippetRequest } from '@mandor/ipc';
import { httpSendOf, type LocalFile, type SendableBody, type SendableBodyOf } from '@mandor/schema';
import { type GrantPlace, localFileSource } from '@mandor/store-fs';

/** A file a body takes: the field it is of, or null for the whole body, and what names it. */
type Slot = { field: string | null; path: string; local?: LocalFile | undefined };

function noSlots(): Slot[] {
    return [];
}

/** The files each type of body takes. */
const SLOTS_OF_TYPE: { [T in SendableBody['type']]: (body: SendableBodyOf<T>) => Slot[] } = {
    binary: (body) => [{ field: null, path: body.file, local: body.local }],
    form: (body) =>
        body.fields
            .filter((field) => field.enabled && field.kind === 'file')
            .map(({ key, value, local }) => ({ field: key, path: value, local })),
    graphql: noSlots,
    grpc: noSlots,
    json: noSlots,
    none: noSlots,
    text: noSlots,
    urlencoded: noSlots,
    xml: noSlots,
};

function slotsIn<T extends SendableBody['type']>(type: T, body: SendableBodyOf<T>): Slot[] {
    return SLOTS_OF_TYPE[type](body);
}

/**
 * The files a request still waits for on this computer, as code written of it lacks them: null for
 * the whole body, else the name of the field. None of them names a file, nor had one chosen here.
 */
export async function waitingFilesOf(
    root: string,
    place: GrantPlace,
    request: CodegenSnippetRequest['request'],
): Promise<(string | null)[]> {
    const { body } = httpSendOf(request);
    const unnamed = slotsIn(body.type, body).filter((slot) => slot.path === '');
    const chosen = await Promise.all(
        unnamed.map(async ({ local }) =>
            local === undefined ? null : localFileSource(root, place, local.id),
        ),
    );

    return unnamed.filter((_slot, index) => chosen[index] === null).map((slot) => slot.field);
}
