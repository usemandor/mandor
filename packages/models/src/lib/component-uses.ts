import type { ModelUsed } from '@mandor/ipc';
import { bridge } from '@mandor/shell';

/** The names of components asked about at once, each list apart. */
export type ComponentNames = { models: readonly string[]; responses: readonly string[] };

/** What calls any of those components; an answer refused counts for nothing. */
export async function componentUses(
    workspaceId: string,
    { models, responses }: ComponentNames,
): Promise<ModelUsed[]> {
    const asked = [];

    if (responses.length > 0) {
        asked.push(bridge.response.uses({ workspaceId, names: [...responses] }));
    }

    if (models.length > 0) {
        asked.push(bridge.model.uses({ workspaceId, names: [...models] }));
    }

    const answers = await Promise.all(asked);

    return answers.flatMap((answer) => (answer.ok ? answer.value : []));
}
