import { readResponseContents } from '@mandor/store-fs';

import { newExamples } from './example-change.js';
import type { ExampleSent } from './example-inputs.js';
import type { McpContext } from './mcp-context.js';
import { findNode } from './node-place.js';

/** The examples sent for the request at a node, over the shared responses of its workspace. */
export async function examplesSent(
    context: McpContext,
    at: string,
    examples: ExampleSent[] | undefined,
    kind: string,
) {
    if (examples === undefined) {
        return undefined;
    }

    const { repo, workspace } = (await findNode(context, at)).found;
    const responses = await readResponseContents(repo.root, workspace.id);

    return { examples: newExamples(examples, kind, responses) };
}
