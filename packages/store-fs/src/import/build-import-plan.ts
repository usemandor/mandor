import {
    importPlan,
    leaveOutUnstored,
    placesInScope,
    resourcesInScope,
    sourceKey,
    withFreeRoutes,
    modelsToldApart,
    responsesToldApart,
    withNamesApart,
    withSettingsKept,
    type FolderSetting,
    type ImportHalf,
    type ImportPlan,
    type ImportPlanEntry,
    type ImportResource,
    type InteropRead,
    type InteropScope,
    type ResourcePlace,
    type StorableKind,
} from '@mandor/interop-core';
import { newId } from '@mandor/schema';

import { titleOfDoc } from '../doc/doc-parts.js';
import { readGlobals } from '../globals/read-globals.js';
import { withGlobalClashes } from './global-clashes.js';
import { holdSecrets, type HeldSecrets } from './held-secrets.js';
import { existingModelsOf, existingResourcesOf, existingResponsesOf } from './import-existing.js';
import { keepCalledModels } from './keep-called-models.js';
import { readTaken } from './leaning-read.js';

/** What an app keeps of an import: the kinds of leaf it stores and the settings of its folders. */
export type ImportKeeps = {
    stores: readonly StorableKind[];
    folderSettings: readonly FolderSetting[];
};

/** What a plan is built against, besides the document. */
export type ImportPlanAsk = ImportKeeps & {
    scope: InteropScope;
    /** One half of the document alone, for the halves that land apart; all of it without. */
    half?: ImportHalf | undefined;
    /** The workspace the plan is compared with; none compares with nothing, as a new one. */
    workspaceId?: string | undefined;
    /** Set when the plan writes over what a person set, which only replacing does. */
    overEdits?: boolean | undefined;
    /** Takes the values of the secrets the document brings, which the plan carries blank. */
    held: HeldSecrets;
    /** The collections of the workspace compared with; all of them without. */
    collections?: readonly string[] | undefined;
    /** What the document is asked to come in as, such as a copy of itself; as it is without. */
    as?: ((resources: readonly ImportResource[]) => readonly ImportResource[]) | undefined;
};

/** An import ready to be read and accepted: the name the document gave itself, and its plan. */
export type BuiltImportPlan = { name: string; plan: ImportPlan };

function asItIs(resources: readonly ImportResource[]): readonly ImportResource[] {
    return resources;
}

/** Who a document speaks for: what any of them wrote before and it carries no more is a removal. */
function sourcesOf(resources: readonly ImportResource[]): ReadonlySet<string> {
    return new Set(resources.map(({ origin }) => sourceKey(origin)));
}

/**
 * The document with its models and shared responses told apart from those of the workspace,
 * before anything cuts it: the two halves of an import must call each one by one name.
 */
async function withNamesTold(
    root: string,
    resources: readonly ImportResource[],
    workspaceId: string | undefined,
): Promise<readonly ImportResource[]> {
    const standingOf = async (place: ResourcePlace, read: typeof existingModelsOf) => {
        const brings = resources.some((resource) => resource.place === place);

        return brings && workspaceId !== undefined ? read(root, workspaceId) : [];
    };

    const models = modelsToldApart(resources, await standingOf('model', existingModelsOf));

    return responsesToldApart(models, await standingOf('response', existingResponsesOf));
}

/** A doc named as the app will show it: the title of its front matter, or else its file name. */
function docNamedAsStored(entry: ImportPlanEntry): ImportPlanEntry {
    const { resource } = entry;
    const text = resource?.fields['text'];

    if (entry.place !== 'doc' || resource === null || typeof text !== 'string') {
        return entry;
    }

    const name = titleOfDoc(text, entry.route);

    return { ...entry, name, resource: { ...resource, name } };
}

/**
 * The plan names each doc as the app will show it once it is written. The name a document gives
 * its doc is not kept: on disk the title is the one in the text, and a preview that promised
 * another would be telling something that never shows.
 */
function docsNamedAsStored(plan: ImportPlan): ImportPlan {
    return { ...plan, entries: plan.entries.map(docNamedAsStored) };
}

/**
 * The whole difference a document read would make in a workspace, without touching disk. What
 * the document holds that the app keeps no place for stays in the plan, unmarked and with its
 * reason; a global the origin already has with another value says it keeps that value. Nothing
 * that stands is in the way: what meets a name or a route of someone else's takes another. The
 * plan may travel where a secret may not, so their values stay behind in `held`.
 */
export async function buildImportPlan(
    root: string,
    read: InteropRead,
    ask: ImportPlanAsk,
): Promise<BuiltImportPlan> {
    const { workspaceId, stores, folderSettings, held, as = asItIs } = ask;
    const { read: taken, scope } = await readTaken(root, read, ask);
    // The scope cuts both sides of the diff: what the document brings beyond it is not written,
    // and what the workspace holds beyond it is not a removal.
    const standing =
        workspaceId === undefined
            ? []
            : await existingResourcesOf(root, workspaceId, {
                  places: placesInScope(scope, ask.half),
                  collections: ask.collections,
              });
    // Asked for as a copy first: a copy is a source of its own, with no model found by it.
    const told = await withNamesTold(root, as(taken.resources), workspaceId);
    const arriving = resourcesInScope(told, scope, ask.half);
    const placed = withFreeRoutes(withNamesApart(arriving, standing, taken.name), standing);
    // Held once each resource is where it will be written, which is how its values are found again.
    const brought = holdSecrets(withSettingsKept(placed, folderSettings), held);
    const plan = importPlan(brought, standing, newId, sourcesOf(taken.resources));
    const globals = brought.some(({ place }) => place === 'globals')
        ? (await readGlobals(root)).variables
        : [];

    const shown = docsNamedAsStored(leaveOutUnstored(plan, stores, folderSettings));
    const whole = async (): Promise<ImportPlan> =>
        ask.half === undefined
            ? shown
            : (await buildImportPlan(root, read, { ...ask, half: undefined, held: new Map() }))
                  .plan;

    return {
        name: read.name,
        plan: await keepCalledModels(
            root,
            workspaceId ?? '',
            withGlobalClashes(shown, globals),
            whole,
        ),
    };
}
