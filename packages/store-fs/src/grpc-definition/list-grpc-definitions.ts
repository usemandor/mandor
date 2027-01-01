import {
    byName,
    type GrpcDefinition,
    type GrpcDefinitionEntry,
    grpcDefinitionFileSchema,
    SEGMENT,
} from '@mandor/schema';

import { namesOrNone } from '../disk/directory-entries.js';
import type { LoadWarning } from '../disk/load-warning.js';
import { readDocument } from '../disk/read-document.js';
import { grpcDefinitionFile, grpcDefinitionsDir } from './grpc-definition-path.js';

const YAML = '.yaml';

/** One definition of the list, and the import that wrote it, which a plan compares against. */
export type ListedGrpcDefinition = GrpcDefinitionEntry & Pick<GrpcDefinition, 'origin'>;

export type ListedGrpcDefinitions = {
    definitions: ListedGrpcDefinition[];
    warnings: LoadWarning[];
};

/** The definitions of a workspace, sorted by name; a file whose name is no id is not one. */
export async function listGrpcDefinitions(
    root: string,
    workspaceId: string,
): Promise<ListedGrpcDefinitions> {
    const names = await namesOrNone(grpcDefinitionsDir(root, workspaceId));
    const ids = names
        .filter((name) => name.endsWith(YAML))
        .map((name) => name.slice(0, -YAML.length))
        .filter((id) => SEGMENT.test(id));
    const reads = await Promise.all(
        ids.map(async (id) => ({
            id,
            read: await readDocument(grpcDefinitionFile(root, workspaceId, id), (input) =>
                grpcDefinitionFileSchema.parse(input),
            ),
        })),
    );

    return {
        definitions: reads
            .flatMap(({ id, read }) =>
                read.ok
                    ? [
                          {
                              id,
                              name: read.value.name,
                              ...(read.value.origin === undefined
                                  ? {}
                                  : { origin: read.value.origin }),
                          },
                      ]
                    : [],
            )
            .toSorted(byName),
        warnings: reads.flatMap(({ read }) => (read.ok ? [] : [read.warning])),
    };
}
