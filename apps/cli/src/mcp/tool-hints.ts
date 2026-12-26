import type { ToolAnnotations } from '@modelcontextprotocol/server';

/**
 * What each kind of tool tells a client before it is called, the same way for every tool of the
 * kind: a client asks the person before one that may take something away or reach past this
 * machine, and never before one that only reads.
 */
export const TOOL_HINTS = {
    /** Reads the files of the repos and changes nothing. */
    read: { readOnlyHint: true, openWorldHint: false },
    /** Adds or edits what it names, and takes nothing away. */
    write: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    /** Takes away what it names; done twice, the second finds nothing to take. */
    remove: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
    },
    /** Reaches the host it names to bring work down, and takes nothing away. */
    connect: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** May write over what an earlier import wrote; the same document twice changes nothing more. */
    import: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
    },
    /** Writes a document outside the workspaces, over a file that is there only when asked. */
    export: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
    },
    /** Sends to the destination written in the item: a request can delete as well as read. */
    send: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
} as const satisfies Record<string, ToolAnnotations>;
