import {
    asCopy,
    replacing,
    type ImportHalf,
    type ImportPlan,
    type ImportResource,
    type ImportWay,
    type InteropRead,
    type InteropScope,
} from '@mandor/interop-core';
import { newId } from '@mandor/schema';
import { buildImportPlan, type HeldSecrets, type ImportKeeps } from '@mandor/store-fs';

import type { CopyName } from './copy-names.js';

/** What each way of bringing a document in does to it. */
type Way = {
    as?: (copyName: CopyName) => (resources: readonly ImportResource[]) => ImportResource[];
    settle: (plan: ImportPlan) => ImportPlan;
    /** Writes over what a person set, which only replacing asks for. */
    overEdits: boolean;
};

const WAYS: Record<ImportWay, Way> = {
    update: { settle: (plan) => plan, overEdits: false },
    replace: { settle: replacing, overEdits: true },
    copy: {
        as: (name) => (resources) => asCopy(resources, { name, mint: newId }),
        settle: (plan) => plan,
        overEdits: false,
    },
};

export type DocumentPlanAsk = ImportKeeps & {
    way: ImportWay;
    scope: InteropScope;
    /** One half of the document alone, for the halves that land apart; all of it without. */
    half?: ImportHalf | undefined;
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
    { way, homes, copyName, ...ask }: DocumentPlanAsk,
): Promise<DocumentPlan> {
    const { as, settle, overEdits } = WAYS[way];
    const held: HeldSecrets = new Map();
    const { name, plan } = await buildImportPlan(root, read, {
        ...ask,
        held,
        overEdits,
        collections: homes,
        as: as?.(copyName),
    });

    return { name, plan: settle(plan), held, overEdits };
}
