import { assertResponseName } from '@mandor/schema';

import { documentOf } from '../disk/document-of.js';
import { documentTextWith } from '../disk/document-text.js';
import {
    addComponentFile,
    createComponents,
    type NewComponent,
} from '../named-model/create-component.js';
import type { ResponseChanges } from './write-response.js';

export type NewResponse = ResponseChanges & {
    name: string;
    folder?: string | undefined;
};

/** Whether a field says something: an empty text or list is a key that does not go. */
function isSaid(value: unknown): boolean {
    return value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0);
}

/** The file of a brand new shared response: no key for what was not said. */
function newResponseFile({ name, folder, ...said }: NewResponse): NewComponent {
    const { status = '200', contentType = '', body = '', ...rest } = said;
    const content = Object.fromEntries(
        Object.entries({ status, contentType, body, ...rest }).filter(([, value]) => isSaid(value)),
    );

    assertResponseName(name);

    return { kind: 'response', name, folder, text: documentTextWith(documentOf(content), {}) };
}

/** Writes one response and leaves the order of its folder as it is, as an import does. */
export async function addResponseFile(
    root: string,
    workspaceId: string,
    response: NewResponse,
): Promise<void> {
    await addComponentFile(root, workspaceId, newResponseFile(response));
}

/** Makes many shared responses, all or none, each last in its folder. */
export async function createResponses(
    root: string,
    workspaceId: string,
    responses: readonly NewResponse[],
): Promise<void> {
    await createComponents(root, workspaceId, responses.map(newResponseFile));
}
