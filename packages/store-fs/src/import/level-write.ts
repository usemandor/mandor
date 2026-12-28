// What one write sets on a level, part by part: the part a person edited stays as they have it,
// and the other keeps following its document.
import {
    CLAIM_PARTS,
    claimTaking,
    followsSomePart,
    partsApart,
    type ClaimPart,
    type ResourcePlace,
} from '@mandor/interop-core';
import type { FolderSettings, ItemOrigin } from '@mandor/schema';

import type { FolderSettingsPatch } from '../collection/write-folder-settings.js';
import {
    carriedBy,
    claimBy,
    claimOf,
    editedParts,
    heldParts,
    replacingPatchOf,
    settingsPatchOf,
} from './carried-settings.js';
import { ownFingerprint, ownFolderFingerprint, type OwnedSettings } from './own-collection.js';
import type { WritableEntry } from './writable-entry.js';

export type LevelRule = {
    /** The hash an import claims the level with. */
    hash: (level: OwnedSettings & { name: string }) => string;
    /** Whether the level keeps a claim when its document brings it nothing. */
    claimsNothing: boolean;
};

const LEVELS = {
    collection: { hash: ownFingerprint, claimsNothing: true },
    folder: { hash: ownFolderFingerprint, claimsNothing: false },
} satisfies Partial<Record<ResourcePlace, LevelRule>>;

export function levelRuleOf(place: ResourcePlace): LevelRule | undefined {
    const rules: Partial<Record<ResourcePlace, LevelRule>> = LEVELS;

    return rules[place];
}

const PATCH_OF: Record<ClaimPart, (patch: FolderSettingsPatch) => FolderSettingsPatch> = {
    settings: ({ description, variables, auth, headers, scripts }) => ({
        description,
        variables,
        auth,
        headers,
        scripts,
    }),
    responses: ({ responses }) => ({ responses }),
};

type Parts = {
    edited: readonly ClaimPart[];
    written: readonly ClaimPart[];
};

/** A written part a person had edited is written over, keeping what only they have. */
function patchOf(
    file: FolderSettings,
    carried: ReturnType<typeof carriedBy>,
    { edited, written }: Parts,
): FolderSettingsPatch {
    const fresh = settingsPatchOf(carried);
    const over = replacingPatchOf(file, carried);

    return written.reduce<FolderSettingsPatch>(
        (patch, part) => ({ ...patch, ...PATCH_OF[part](edited.includes(part) ? over : fresh) }),
        {},
    );
}

export type LevelWrite = {
    /** What the write sets; none when the level a person has takes nothing from the document. */
    patch: FolderSettingsPatch | undefined;
    /** The claim that goes beside the patch: what was written, and for the rest what it was. */
    importOrigin: ItemOrigin | undefined;
    /** The document changes what a person holds, and nothing else of the level takes from it. */
    refused: boolean;
};

export function levelWrite(
    level: keyof typeof LEVELS,
    file: FolderSettings,
    entry: WritableEntry,
    overEdits: boolean,
): LevelWrite {
    const { hash, claimsNothing } = LEVELS[level];
    const carried = carriedBy(entry);
    const { origin } = entry.resource;
    const held = hash(file);
    const brought = hash({ name: entry.name, ...carried });
    const claimed = claimBy(file, origin) ?? '';
    const brings = heldParts(carried);
    const holds = heldParts(file);
    const edited = editedParts(file, origin, held);
    const kept = edited.filter((part) => !(overEdits && brings.includes(part)));
    const written = CLAIM_PARTS.filter((part) => !kept.includes(part));
    const touches = written.some((part) => brings.includes(part) || holds.includes(part));
    const changed = partsApart(claimed, brought);
    const left = kept.some((part) => brings.includes(part) && changed.includes(part));
    const claims = claimsNothing || brings.length > 0 || kept.length > 0;

    return {
        patch:
            kept.length === 0 || touches ? patchOf(file, carried, { edited, written }) : undefined,
        importOrigin: claims ? claimOf(origin, claimTaking(brought, claimed, kept)) : undefined,
        refused: !overEdits && left && !followsSomePart(claimed, held, brought),
    };
}
