import { Client, InMemoryTransport, type Tool } from '@modelcontextprotocol/client';

import type { McpContext } from '../mcp/mcp-context.js';
import { mandorMcpServer } from '../mcp/mcp-server.js';
import type { TellProgress } from './tool-progress.js';

/** A tool may run a whole collection: how long it takes is for it, and Ctrl+C, to say. */
const NO_TIMEOUT_MS = 2_147_483_647;

/** What a tool answered: its text, and whether that text is why it did not do it. */
export type ToolAnswer = { refused: boolean; text: string };

/** The server of `mandor mcp`, spoken to from this process, as an agent speaks to it. */
export type ToolSession = {
    tools: () => Promise<Tool[]>;
    /** With `tell`, a tool that says how far it is, is heard as it goes. */
    call: (
        name: string,
        input: Record<string, unknown>,
        tell?: TellProgress,
    ) => Promise<ToolAnswer>;
    close: () => Promise<void>;
};

/**
 * Starts the server `mandor mcp` serves and connects to it with no wire: every tool it
 * registers, its checks and its refusals are the ones an agent meets, with nothing listed
 * twice. A call is not cancelled from this side: Ctrl+C reaches the tools by the signal of
 * `context`, and the answer of the call is what says they are done with what they had open.
 */
export async function startToolSession(context: McpContext): Promise<ToolSession> {
    const server = mandorMcpServer(context);
    const client = new Client({ name: 'mandor-cli', version: context.io.version });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();

    await server.connect(serverSide);
    await client.connect(clientSide);

    return {
        tools: async () => (await client.listTools()).tools,
        call: async (name, input, tell) => {
            const result = await client.callTool(
                { name, arguments: input },
                { timeout: NO_TIMEOUT_MS, ...(tell === undefined ? {} : { onprogress: tell }) },
            );
            const text = result.content
                .map((block) => ('text' in block ? block.text : ''))
                .join('');

            return { refused: result.isError === true, text };
        },
        close: async () => {
            await client.close();
            await server.close();
        },
    };
}
