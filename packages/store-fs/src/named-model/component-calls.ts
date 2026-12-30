import { documentTextWith } from '../disk/document-text.js';
import { callingRequests } from '../named-response/calling-requests.js';
import { callingFiles } from './calling-files.js';
import { claimFollowed } from './claim-followed.js';
import type { Component, ComponentKind } from './component.js';
import { type ModelUse, usesOf } from './model-uses.js';
import { textWithCallsRenamed } from './renamed-text.js';

/** A file that calls what is renamed, and the text it takes once it calls it `to`. */
export type Rewrite = { file: string; path: string; text: string; renamed: (to: string) => string };

/** What a rename did: the uses it rewrote, and the scripts that still write the old name. */
export type ModelRenamed = { renamed: number; review: ModelUse[] };

export type Calls = { rewrites: Rewrite[]; outcome: ModelRenamed };

/** The calls to a model: the `$ref` of the schemas, and the scripts that write it as text. */
async function modelCalls(root: string, workspaceId: string, name: string): Promise<Calls> {
    const calling = await callingFiles(root, workspaceId, [name]);
    const uses = usesOf(calling);
    const rewritten = uses.filter((use) => use.rewritten).flatMap((use) => use.at);
    const rewrites = calling
        .filter((each) => each.calls.length > 0)
        .map((each) => ({
            file: each.file,
            path: each.path,
            text: each.text,
            renamed: (to: string) => textWithCallsRenamed(each, name, to),
        }));
    const review = uses.filter((use) => !use.rewritten);

    return { rewrites, outcome: { renamed: rewritten.length, review } };
}

/** The calls to a shared response: the `$ref` of the examples of the requests. */
async function responseCalls(root: string, workspaceId: string, name: string): Promise<Calls> {
    const calling = await callingRequests(root, workspaceId, name);
    const rewrites = calling.map((each) => ({
        file: each.file,
        path: each.path,
        text: each.text,
        renamed: (to: string) => {
            for (const node of each.calls) {
                node.value = to;
            }

            return claimFollowed(each, documentTextWith(each.document, {}));
        },
    }));
    const renamed = calling.reduce((sum, { calls }) => sum + calls.length, 0);

    return { rewrites, outcome: { renamed, review: [] } };
}

const OF_KIND: Record<ComponentKind, typeof modelCalls> = {
    model: modelCalls,
    response: responseCalls,
};

/** What calls a model or a shared response, ready to call it by another name. */
export function componentCalls(
    root: string,
    workspaceId: string,
    { kind, name }: Component,
): Promise<Calls> {
    return OF_KIND[kind](root, workspaceId, name);
}
