import type { ActivityRecord } from '@mandor/ipc';
import { calledSchema } from '@mandor/models';
import { inboundAddressOf, SOCKETIO_MESSAGE_ITEM_KIND } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { loadSchemaChecker, validateTemplateText, type TemplateIssue } from '@mandor/validate';

import { inboundSchemas } from './inbound-schema.js';

/**
 * One verdict per entry, held by the entry itself: it lasts as long as the activity keeps the
 * entry, however many that is, and goes with it.
 */
const VERDICTS = new WeakMap<{ id: string }, TemplateIssue[]>();

/** The verdict an entry was given, for the views that open it after the row judged it. */
export function inboundVerdictOf(entry: { id: string }): TemplateIssue[] | undefined {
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
): Promise<TemplateIssue[]> {
    const kept = VERDICTS.get(entry);

    if (kept !== undefined) {
        return kept;
    }

    const schemas = inboundSchemas();
    const asked = inboundAddressOf(record);

    if (schemas === undefined || asked === null) {
        VERDICTS.set(entry, []);

        return [];
    }

    const named = asked.kind === SOCKETIO_MESSAGE_ITEM_KIND;
    const schema = await schemas.schemaForChannel(asked.channel, named);

    if (schema === undefined || schema.trim() === '') {
        VERDICTS.set(entry, []);

        return [];
    }

    const workspaceId = shellStore.getState().activeWorkspaceId ?? '';
    const [judged] = await Promise.all([calledSchema(workspaceId, schema), loadSchemaChecker()]);
    const issues = validateTemplateText(judged, record.data);

    VERDICTS.set(entry, issues);

    return issues;
}
