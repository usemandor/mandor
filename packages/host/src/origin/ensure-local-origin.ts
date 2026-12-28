import { createPlainI18n, type Language } from '@mandor/i18n';
import { createLocalOrigin, type WorkspaceKind } from '@mandor/schema';
import { rememberOrigin, type StoredOrigin } from '@mandor/store-fs';

import { defaultRepoRoot } from '../repo/default-repo-root.js';
import { ensureLocalRepo } from '../repo/ensure-local-repo.js';

/**
 * The name of the one origin that exists from the first start. It is a proper name, not a
 * label: the interface shows it as it is, the way it shows the name of a workspace.
 */
const LOCAL_ORIGIN_NAME = 'Local';

/** What the app decides about its local origin: the workspaces it holds and its folder on disk. */
export type LocalOriginApp = { kind: WorkspaceKind; repoFolder: string };

/**
 * `Local` is the ground the app stands on: it exists from the first start, whether or not the
 * user ever asked for it, and it is registered on every boot. `ensureLocalRepo` is idempotent,
 * so a machine that already has it is read, never rewritten. The names it writes the first
 * time are in the language main speaks then, the one the menu speaks.
 */
export async function ensureLocalOrigin(
    { kind, repoFolder }: LocalOriginApp,
    userDataDir: string,
    language: Language,
): Promise<StoredOrigin> {
    const root = defaultRepoRoot(repoFolder);
    const messages = createPlainI18n(language);

    await ensureLocalRepo({
        name: messages.t('origins:defaultName'),
        workspaceName: messages.t('workspace:defaultName'),
        kind,
        root,
    });

    const local = { ...createLocalOrigin(LOCAL_ORIGIN_NAME), root };

    await rememberOrigin(userDataDir, local);

    return local;
}
