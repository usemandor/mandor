import { undoTrailer, type UndoKind } from '../history/undo-trailer.js';

/**
 * What the app did, in the terms the history should read in. The message is built here and
 * not by the caller so the log stays stable: the same change always reads the same way, and
 * a reader of `git log` can tell what Mandor did without opening the diff.
 */
export type RepoChange =
    | { kind: 'init-repo' }
    | { kind: 'empty-repo' }
    | { kind: 'create-workspace'; name: string }
    | { kind: 'rename-workspace'; name: string }
    | { kind: 'delete-workspace'; name: string }
    | { kind: 'create-connection'; name: string }
    | { kind: 'update-connection'; name: string }
    | { kind: 'delete-connection'; name: string }
    | { kind: 'create-environment'; name: string }
    | { kind: 'update-environment'; name: string }
    | { kind: 'update-globals' }
    | { kind: 'set-default-environment'; name: string }
    | { kind: 'delete-environment'; name: string }
    | { kind: 'import-document'; name: string }
    | { kind: 'create-item'; name: string }
    | { kind: 'update-item'; name: string }
    | { kind: 'rename-item'; name: string }
    | { kind: 'move-item'; name: string; to: string }
    | { kind: 'delete-item'; name: string }
    | { kind: 'create-folder'; name: string }
    | { kind: 'rename-folder'; name: string }
    | { kind: 'move-folder'; name: string; to: string }
    | { kind: 'delete-folder'; name: string }
    | { kind: 'reorder-folder'; name: string }
    | { kind: 'update-folder'; name: string }
    | { kind: 'create-doc'; name: string }
    | { kind: 'update-doc'; name: string }
    | { kind: 'rename-doc'; name: string }
    | { kind: 'move-doc'; name: string; to: string }
    | { kind: 'delete-doc'; name: string }
    | { kind: 'create-model'; name: string }
    | { kind: 'update-model'; name: string }
    | { kind: 'rename-model'; name: string }
    | { kind: 'move-model'; name: string; to: string }
    | { kind: 'delete-model'; name: string }
    | { kind: 'create-response'; name: string }
    | { kind: 'update-response'; name: string }
    | { kind: 'rename-response'; name: string }
    | { kind: 'move-response'; name: string; to: string }
    | { kind: 'delete-response'; name: string }
    | { kind: 'import-graphql-schema'; name: string }
    | { kind: 'update-graphql-schema'; name: string }
    | { kind: 'rename-graphql-schema'; name: string }
    | { kind: 'delete-graphql-schema'; name: string }
    | { kind: 'add-grpc-definition'; name: string }
    | { kind: 'update-grpc-definition'; name: string }
    | { kind: 'rename-grpc-definition'; name: string }
    | { kind: 'delete-grpc-definition'; name: string }
    | { kind: 'update-auth'; name: string }
    | { kind: 'merge-origin'; name: string }
    | { kind: 'resolve-conflict'; name: string }
    | { kind: 'migrate-format' }
    | { kind: 'untrack-private' }
    | { kind: 'outside-edit'; path: string }
    | { kind: 'outside-edits'; count: number }
    | { kind: 'batch-writes'; count: number }
    | { kind: 'undo-change'; undoes: UndoKind; id: string };

/**
 * A name the file does not carry reads as `unnamed`: the subject never goes blank, and never
 * falls back to the file the name should have come from.
 */
function named(text: string): string {
    return text === '' ? 'unnamed' : text;
}

/**
 * English, present tense, no punctuation: the shape every commit of Mandor has. One builder
 * per kind, and no branch anywhere — a change names itself through the table and nothing
 * decides on the way out.
 */
const BUILDERS: {
    [Kind in RepoChange['kind']]: (change: Extract<RepoChange, { kind: Kind }>) => string;
} = {
    'init-repo': () => 'init repo',
    'empty-repo': () => 'empty repo',
    'create-workspace': (change) => `create workspace ${named(change.name)}`,
    'rename-workspace': (change) => `rename workspace ${named(change.name)}`,
    'delete-workspace': (change) => `delete workspace ${named(change.name)}`,
    'create-connection': (change) => `create connection ${named(change.name)}`,
    'update-connection': (change) => `update connection ${named(change.name)}`,
    'delete-connection': (change) => `delete connection ${named(change.name)}`,
    'create-environment': (change) => `create environment ${named(change.name)}`,
    'update-environment': (change) => `update environment ${named(change.name)}`,
    'update-globals': () => 'update globals',
    'set-default-environment': (change) =>
        `set the default environment of workspace ${named(change.name)}`,
    'delete-environment': (change) => `delete environment ${named(change.name)}`,
    'import-document': (change) => `import document ${named(change.name)}`,
    'create-item': (change) => `create item ${named(change.name)}`,
    'update-item': (change) => `update item ${named(change.name)}`,
    'rename-item': (change) => `rename item ${named(change.name)}`,
    'move-item': (change) => `move item ${named(change.name)} to ${named(change.to)}`,
    'delete-item': (change) => `delete item ${named(change.name)}`,
    'create-folder': (change) => `create folder ${named(change.name)}`,
    'rename-folder': (change) => `rename folder ${named(change.name)}`,
    'move-folder': (change) => `move folder ${named(change.name)} to ${named(change.to)}`,
    'delete-folder': (change) => `delete folder ${named(change.name)}`,
    'reorder-folder': (change) => `reorder folder ${named(change.name)}`,
    'update-folder': (change) => `update folder ${named(change.name)}`,
    'create-doc': (change) => `create doc ${named(change.name)}`,
    'update-doc': (change) => `update doc ${named(change.name)}`,
    'rename-doc': (change) => `rename doc ${named(change.name)}`,
    'move-doc': (change) => `move doc ${named(change.name)} to ${named(change.to)}`,
    'delete-doc': (change) => `delete doc ${named(change.name)}`,
    'create-model': (change) => `create model ${named(change.name)}`,
    'update-model': (change) => `update model ${named(change.name)}`,
    'rename-model': (change) => `rename model ${named(change.name)}`,
    'move-model': (change) => `move model ${named(change.name)} to ${named(change.to)}`,
    'delete-model': (change) => `delete model ${named(change.name)}`,
    'create-response': (change) => `create response ${named(change.name)}`,
    'update-response': (change) => `update response ${named(change.name)}`,
    'rename-response': (change) => `rename response ${named(change.name)}`,
    'move-response': (change) => `move response ${named(change.name)} to ${named(change.to)}`,
    'delete-response': (change) => `delete response ${named(change.name)}`,
    'import-graphql-schema': (change) => `import graphql schema ${named(change.name)}`,
    'update-graphql-schema': (change) => `update graphql schema ${named(change.name)}`,
    'rename-graphql-schema': (change) => `rename graphql schema ${named(change.name)}`,
    'delete-graphql-schema': (change) => `delete graphql schema ${named(change.name)}`,
    'add-grpc-definition': (change) => `add grpc definition ${named(change.name)}`,
    'update-grpc-definition': (change) => `update grpc definition ${named(change.name)}`,
    'rename-grpc-definition': (change) => `rename grpc definition ${named(change.name)}`,
    'delete-grpc-definition': (change) => `delete grpc definition ${named(change.name)}`,
    'update-auth': (change) => `update auth ${named(change.name)}`,
    'merge-origin': (change) => `merge changes of ${named(change.name)}`,
    'resolve-conflict': (change) => `resolve conflict in ${named(change.name)}`,
    'migrate-format': () => 'migrate repo format',
    'untrack-private': () => 'untrack private files',
    'outside-edit': (change) => `update ${change.path}`,
    'outside-edits': (change) => `update ${String(change.count)} files`,
    'batch-writes': (change) => `update ${String(change.count)} files in one batch`,
    'undo-change': (change) =>
        `${change.undoes} a change\n\n${undoTrailer(change.undoes, change.id)}`,
};

/** The subject the history keeps for one change. */
export function commitMessage(change: RepoChange): string {
    return messageBy(change.kind, change);
}

/** The kind and the change travel apart, so the compiler pairs the builder with its own change. */
function messageBy<Kind extends RepoChange['kind']>(
    kind: Kind,
    change: Extract<RepoChange, { kind: Kind }>,
): string {
    return BUILDERS[kind](change);
}
