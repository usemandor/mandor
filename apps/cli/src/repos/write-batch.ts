import { randomUUID } from 'node:crypto';

/**
 * The writes of one `--batch`: each is owed as it lands, so a process that dies loses none, and
 * all of them are saved together when the batch ends, one commit an origin instead of one a line.
 * While it runs, whoever else saves in those origins leaves its files to it.
 */
export type WriteBatch = {
    /** What tells its owed writes apart from those of any other command. */
    id: string;
    /** The repos it wrote in, each with what gives up its claim there. */
    roots: Map<string, () => Promise<void>>;
};

export function startWriteBatch(): WriteBatch {
    return { id: randomUUID(), roots: new Map() };
}
