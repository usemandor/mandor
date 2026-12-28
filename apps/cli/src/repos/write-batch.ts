import { randomUUID } from 'node:crypto';

/**
 * The writes of one `--batch`: each is owed as it lands, so a process that dies loses none, and
 * all of them are saved together when the batch ends, one commit an origin instead of one a line.
 */
export type WriteBatch = {
    /** What tells its owed writes apart from those of any other command. */
    id: string;
    /** The repos it wrote in. */
    roots: Set<string>;
};

export function startWriteBatch(): WriteBatch {
    return { id: randomUUID(), roots: new Set() };
}
