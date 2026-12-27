import type { Tool } from '@modelcontextprotocol/client';
import { closestMatch } from 'leven';

import { UsageError } from '../cli/usage-error.js';
import type { McpContext } from '../mcp/mcp-context.js';
import { startToolSession } from './tool-session.js';

/** The only flag of `mandor mcp` that adds tools: the others change what they may do. */
const GATE = '--allow-execute';

/** How many letters a name may be off and still be taken for the one meant. */
const NEAR = 4;

/** A tool, and the flag it still needs to run; null when it runs as started. */
export type ListedTool = Tool & { requires: string | null };

/**
 * Every tool there is, those the command as written cannot run included: they are read from a
 * server allowed to send, which lists and runs nothing.
 */
export async function toolCatalog(context: McpContext): Promise<ListedTool[]> {
    const allowed = { ...context.allow, execute: true };
    const [written, every] = await Promise.all([
        startToolSession(context),
        startToolSession({ ...context, allow: allowed }),
    ]);
    const runnable = new Set((await written.tools()).map(({ name }) => name));
    const tools = await every.tools();

    await Promise.all([written.close(), every.close()]);

    return tools.map((tool) => ({ ...tool, requires: runnable.has(tool.name) ? null : GATE }));
}

/** The tool of this name; written wrong, the one it resembles is offered. */
export function namedTool(tools: readonly ListedTool[], name: string): ListedTool {
    const found = tools.find((tool) => tool.name === name);

    if (found !== undefined) {
        return found;
    }

    const names = tools.map((tool) => tool.name);
    const near = closestMatch(name, names, { maxDistance: NEAR });
    const hint = near === undefined ? '"mandor tool" lists them.' : `Did you mean "${near}"?`;

    throw new UsageError(`No tool is named "${name}". ${hint}`);
}

/**
 * A tool the command as written cannot run is told apart from one that is not there: the first
 * is told the flag it needs.
 */
export function runnableTool(tools: readonly ListedTool[], name: string): string {
    const { requires } = namedTool(tools, name);

    if (requires !== null) {
        throw new UsageError(`${name} needs ${requires}: add it to this command.`);
    }

    return name;
}
