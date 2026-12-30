import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import { missingResponsesOf, type WorkspaceData } from '@mandor/interop-core';
import { loadRepo, readModelSchemas, workspaceDataOf } from '@mandor/store-fs';

import { markedPath } from '../address/marked-name.js';
import { similarName } from '../named-model/similar-name.js';
import { brokenExamples, type BrokenExample, writtenExamples } from './written-examples.js';

/** An example that calls a shared response its workspace does not have. */
export type MissingResponse = { item: string; at: string; name: string; similar?: string };

/** What the requests of a repo answer wrong: examples off their schema and calls to nothing. */
export type RepoExamples = {
    brokenExamples: BrokenExample[];
    missingResponses: MissingResponse[];
};

function missingIn(data: WorkspaceData): MissingResponse[] {
    const there = (data.responses ?? []).map(({ name }) => name);

    return missingResponsesOf(data, []).flatMap(({ name, callers }) =>
        callers.map(({ path, mark }) => ({
            item: markedPath([data.name, ...path], mark),
            at: `/examples/${name}`,
            name,
            ...similarName(name, there),
        })),
    );
}

async function ofWorkspace(root: string, workspaceId: string): Promise<RepoExamples> {
    const data = await workspaceDataOf(root, workspaceId, { schemaBytes: MAX_SCHEMA_BYTES });
    const models = await readModelSchemas(root, workspaceId);
    const found = await brokenExamples(writtenExamples(data), models);

    return {
        brokenExamples: found.map((each) => ({ ...each, item: `${data.name}/${each.item}` })),
        missingResponses: missingIn(data),
    };
}

/** Every example of a repo that is wrong, a workspace at a time. */
export async function repoExamples(root: string): Promise<RepoExamples> {
    const { workspaces } = await loadRepo(root);
    const found: RepoExamples = { brokenExamples: [], missingResponses: [] };

    for (const { id } of workspaces) {
        const each = await ofWorkspace(root, id);

        found.brokenExamples.push(...each.brokenExamples);
        found.missingResponses.push(...each.missingResponses);
    }

    return found;
}
