import type { AppName } from '../repos/app-names.js';
import type { McpContext } from './mcp-context.js';

/**
 * Whether the server offers the tools of one app: a server started for the other one does not
 * list them. A tool of both apps asks nothing and is always there.
 */
export function offers({ app }: McpContext, owner: AppName): boolean {
    return app === null || app === owner;
}
