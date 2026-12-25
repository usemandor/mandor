import {
    asCopy,
    replacing,
    withFreeRoutes,
    type ImportPlan,
    type ImportWay,
    type InteropRead,
    type InteropScope,
} from '@mandor/interop-core';
import { newId } from '@mandor/schema';
import {
    buildImportPlan,
    type BuildImportArrange,
    type HeldSecrets,
    type ImportKeeps,
} from '@mandor/store-fs';

import type { CopyName } from './copy-names.js';

/** What each way of bringing a document in does to it. */
type Way = {
    arrange: (copyName: CopyName) => BuildImportArrange;
    settle: (plan: ImportPlan) => ImportPlan;
    /** Writes over what a person set, which only replacing asks for. */
    overEdits: boolean;
};

const WAYS: Record<ImportWay, Way> = {
    update: { arrange: () => withFreeRoutes, settle: (plan) => plan, overEdits: false },
    replace: { arrange: () => withFreeRoutes, settle: replacing, overEdits: true },
    copy: {
        arrange: (copyName) => (resources, existing) =>
            withFreeRoutes(asCopy(resources, { name: copyName, mint: newId }), existing),
        settle: (plan) => plan,
        overEdits: false,
    },
};

export type DocumentPlanAsk = ImportKeeps & {
    way: ImportWay;
    scope: InteropScope;
    /** The workspace compared with; none for one that is not there yet. */
    workspaceId?: string | undefined;
    /** The standing collections this document writes over. */
    homes: readonly string[];
    copyName: CopyName;
};

export type DocumentPlan = {
    name: string;
    plan: ImportPlan;
    /** The values of the secrets the document brings, which the plan carries blank. */
    held: HeldSecrets;
    overEdits: boolean;
};

/** The plan of one document against what stands now, in the way it was asked to come in. */
export async function planDocument(
    root: string,
    read: InteropRead,
    { way, scope, workspaceId, homes, copyName, stores, folderSettings }: DocumentPlanAsk,
): Promise<DocumentPlan> {
    const { arrange, settle, overEdits } = WAYS[way];
    const held: HeldSecrets = new Map();
    const { name, plan } = await buildImportPlan(root, read, {
        scope,
        workspaceId,
        stores,
        folderSettings,
        held,
        collections: homes,
        arrange: arrange(copyName),
    });

    return { name, plan: settle(plan), held, overEdits };
}
