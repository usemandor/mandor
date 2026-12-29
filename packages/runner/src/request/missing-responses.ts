import { namedResponses } from '@mandor/schema';
import { readResponseContents } from '@mandor/store-fs';

/** An example that calls a shared response nobody has, where it is written. */
export type MissingResponse = { at: string; name: string; similar?: string };

/**
 * The shared responses the examples of an item call and the workspace does not have. One that
 * calls none costs no read of the disk.
 */
export async function missingResponses(
    body: Record<string, unknown>,
    { root, workspaceId }: { root: string; workspaceId: string },
): Promise<MissingResponse[]> {
    const names = namedResponses({ body });

    if (names.length === 0) {
        return [];
    }

    const there = await readResponseContents(root, workspaceId);

    return names
        .filter((name) => !there.has(name))
        .map((name) => ({ at: `/examples/${name}`, name }));
}
