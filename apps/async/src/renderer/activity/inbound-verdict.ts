import type { ActivityRecord } from '@mandor/ipc';
import { calledSchema } from '@mandor/models';
import { inboundAddressOf, SOCKETIO_MESSAGE_ITEM_KIND } from '@mandor/schema';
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
 * What the schema judge says of one inbound frame, judged once and remembered. The verdict the
 * row shows and the one the schema mark of the filter reads come from here, so a frame is
 * judged once no matter who asked first.
 */
export async function judgeInbound(
    entry: { id: string },
    record: ActivityRecord,
): Promise<InboundVerdict> {
    const kept = VERDICTS.get(entry);

    if (kept !== undefined) {
        return kept;
    }

    const schemas = inboundSchemas();
    const asked = inboundAddressOf(record);

    if (schemas === undefined || asked === null) {
        VERDICTS.set(entry, NOTHING_JUDGED);

        return NOTHING_JUDGED;
    }

    const named = asked.kind === SOCKETIO_MESSAGE_ITEM_KIND;
    const schema = await schemas.schemaForChannel(asked.channel, named);

    if (schema === undefined || schema.trim() === '') {
        VERDICTS.set(entry, NOTHING_JUDGED);

        return NOTHING_JUDGED;
    }

    const workspaceId = shellStore.getState().activeWorkspaceId ?? '';
    const [judged] = await Promise.all([calledSchema(workspaceId, schema), loadSchemaChecker()]);
    const issues = validateTemplateText(judged.text, record.data);
    const verdict = { issues, unchecked: judged.unchecked };

    VERDICTS.set(entry, verdict);

    return verdict;
}
