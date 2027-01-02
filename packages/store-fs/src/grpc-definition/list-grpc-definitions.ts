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

/** Every file of a workspace that is named as a definition, as it reads. */
async function definitionReads(root: string, workspaceId: string) {
    const names = await namesOrNone(grpcDefinitionsDir(root, workspaceId));
    const ids = names
        .filter((name) => name.endsWith(YAML))
        .map((name) => name.slice(0, -YAML.length))
        .filter((id) => SEGMENT.test(id));

    return Promise.all(
        ids.map(async (id) => ({
            id,
            read: await readDocument(grpcDefinitionFile(root, workspaceId, id), (input) =>
                grpcDefinitionFileSchema.parse(input),
            ),
        })),
    );
}

/**
 * Every definition that reads, with the texts of its files, sorted by name; one that does not
 * read is told by the list.
 */
export async function readGrpcDefinitions(
    root: string,
    workspaceId: string,
): Promise<GrpcDefinition[]> {
    const reads = await definitionReads(root, workspaceId);

    return reads
        .flatMap(({ id, read }) => (read.ok ? [{ id, ...read.value }] : []))
        .toSorted(byName);
}

/** The definitions of a workspace, sorted by name; a file whose name is no id is not one. */
export async function listGrpcDefinitions(
    root: string,
    workspaceId: string,
): Promise<ListedGrpcDefinitions> {
    const reads = await definitionReads(root, workspaceId);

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
