import { nodeIdOf } from '../mcp/node-place.js';

type Named = { id: string };

/**
 * The run with each request named by the id `--id` and the tools take: the runner knows it by its
 * path inside the workspace alone.
 */
export function identifiedRun<Run extends { steps: Named[]; unreadable: Named[] }>(
    run: Run,
    workspaceId: string,
): Run {
    function identified<Each extends Named>(each: Each): Each {
        return { ...each, id: nodeIdOf(workspaceId, each.id) };
    }

    return {
        ...run,
        steps: run.steps.map(identified),
        unreadable: run.unreadable.map(identified),
    };
}
