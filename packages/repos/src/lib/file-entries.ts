import type { ConflictSummary } from '@mandor/ipc';

export type ConflictAreaName = ConflictSummary['entity']['area'];

/** One line of the list of files: the heading of a group, or a file of it. */
export type FileEntry =
    | {
          kind: 'group';
          key: string;
          area: ConflictAreaName;
          workspace: string;
          collection: string;
      }
    | { kind: 'file'; key: string; file: ConflictSummary };

function groupOf({ entity, place }: ConflictSummary): string {
    return JSON.stringify([entity.area, place.workspace ?? '', place.collection ?? '']);
}

/** The files under the place each sits in, the places in the order they first turn up. */
export function fileEntries(files: readonly ConflictSummary[]): FileEntry[] {
    const groups = new Map<string, ConflictSummary[]>();

    for (const file of files) {
        const key = groupOf(file);

        groups.set(key, [...(groups.get(key) ?? []), file]);
    }

    return [...groups].flatMap(([key, members]) => [
        {
            kind: 'group',
            key,
            area: members[0]?.entity.area ?? 'repo',
            workspace: members[0]?.place.workspace ?? '',
            collection: members[0]?.place.collection ?? '',
        } satisfies FileEntry,
        ...members.map((file): FileEntry => ({ kind: 'file', key: file.id, file })),
    ]);
}
