import type { ActivityRecord } from '@mandor/ipc';
import { calledSchema, withoutModels } from '@mandor/models';
import { inboundAddressOf, judgedPayload } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import {
    loadSchemaChecker,
    validateTemplateText,
    type TemplateIssue,
    type UncheckedModel,
} from '@mandor/validate';

import { inboundSchemas } from './inbound-schema.js';

/** What a frame breaks of its schema, and the models of it the frame was not set against. */
export type InboundVerdict = {
    issues: readonly TemplateIssue[];
    unchecked: readonly UncheckedModel[];
};

/**
 * The largest frame a row or the schema mark of the filter judges: about 13 ms of one draw.
 * Past it only the detail of the frame, opened by hand, judges it.
 */
export const ROW_JUDGE_LIMIT = 128 * 1024;

/** The verdict of a frame nothing was promised of. */
export const NOTHING_JUDGED: InboundVerdict = { issues: [], unchecked: [] };

/**
 * One verdict per entry, held by the entry itself: it lasts as long as the activity keeps the
 * entry, however many that is, and goes with it.
 */
const VERDICTS = new WeakMap<{ id: string }, InboundVerdict>();

/** The verdict an entry was given, for the views that open it after the row judged it. */
export function inboundVerdictOf(entry: { id: string }): InboundVerdict | undefined {
    return VERDICTS.get(entry);
}

/**
 * The schema the channel or event of a frame promises it, or nothing for a frame that pairs with
 * no item, or with one that has none.
 */
async function promisedSchema(record: ActivityRecord): Promise<string | undefined> {
    const schemas = inboundSchemas();

    // A reply of a call is typed by its method: no message of the collection promises it anything.
    if (schemas === undefined || record.grpc !== undefined) {
        return undefined;
    }

    // Read only when somebody can answer it: naming a frame parses all of it.
    const asked = inboundAddressOf(record);

    if (asked === null) {
        return undefined;
    }

    const schema = await schemas.schemaForChannel(asked.channel, asked.kind);

    return schema?.trim() === '' ? undefined : schema;
}

/** A frame set against its schema, and whether that may be kept as what is said of it. */
async function judged(
    workspaceId: string,
    record: ActivityRecord,
): Promise<{ verdict: InboundVerdict; final: boolean }> {
    const schema = await promisedSchema(record);

    if (schema === undefined) {
        return { verdict: NOTHING_JUDGED, final: true };
    }

    const [called] = await Promise.all([calledSchema(workspaceId, schema), loadSchemaChecker()]);

    // Without its models a frame says which were not checked, and is judged again when asked.
    if (called === undefined) {
        const { unchecked } = withoutModels(schema);

        return { verdict: { issues: [], unchecked }, final: false };
    }

    const issues = validateTemplateText(called.text, judgedPayload(record));

    return { verdict: { issues, unchecked: called.unchecked }, final: true };
}

/**
 * What the schema judge says of one inbound frame, judged once and remembered. The verdict the
 * row shows and the one the schema mark of the filter reads come from here, so a frame is
 * judged once no matter who asked first. A frame whose workspace was left while it was judged
 * keeps nothing: what it was set against may be another's.
 */
export async function judgeInbound(
    entry: { id: string },
    record: ActivityRecord,
): Promise<InboundVerdict> {
    const kept = VERDICTS.get(entry);

    if (kept !== undefined) {
        return kept;
    }

    const workspaceId = shellStore.getState().activeWorkspaceId ?? '';
    const { verdict, final } = await judged(workspaceId, record);

    if (final && (shellStore.getState().activeWorkspaceId ?? '') === workspaceId) {
        VERDICTS.set(entry, verdict);
    }

    return verdict;
}
