import { join } from 'node:path';

import { assertSegment } from '@mandor/schema';

import { workspaceDir } from '../workspace/workspace-path.js';

const DEFINITIONS_DIR = 'grpc-definitions';

/** The folder that holds the gRPC definitions of a workspace. */
export function grpcDefinitionsDir(root: string, workspaceId: string): string {
    return join(workspaceDir(root, workspaceId), DEFINITIONS_DIR);
}

/** The one file of a definition: its name and the texts of its `.proto` files. */
export function grpcDefinitionFile(root: string, workspaceId: string, id: string): string {
    assertSegment(id);

    return join(grpcDefinitionsDir(root, workspaceId), `${id}.yaml`);
}
