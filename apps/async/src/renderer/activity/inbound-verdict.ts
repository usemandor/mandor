import type { ActivityRecord } from '@mandor/ipc';
import { loadSchemaChecker, validateTemplateText, type TemplateIssue } from '@mandor/validate';

import { inboundSchemas } from './inbound-schema.js';
import { eventNameOf } from './lib/event-name.js';
import { isParsablePayload } from './lib/parsable-payload.js';

/**
 * One verdict per entry, held by the entry itself: it lasts as long as the activity keeps the
 * entry, however many that is, and goes with it.
 */
const VERDICTS = new WeakMap<{ id: string }, TemplateIssue[]>();

/**
 * What an inbound frame must look like before the judge reads it: text JSON within the limit.
 * Both views that judge — the row and the schema mark of the filter — ask this first, so a
 * frame is either judged by both or by neither.
 */
export function judgeable(record: ActivityRecord): boolean {
    return record.direction === 'in' && isParsablePayload(record.data);
}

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
    // The event the transport named, else the one the payload names.
    const channel = record.event ?? eventNameOf(record.data);

    if (schemas === undefined || channel === null) {
        VERDICTS.set(entry, []);

        return [];
    }

    const schema = await schemas.schemaForChannel(channel, record.event !== undefined);

    if (schema === undefined || schema.trim() === '') {
        VERDICTS.set(entry, []);

        return [];
    }

    await loadSchemaChecker();

    const issues = validateTemplateText(schema, record.data);

    VERDICTS.set(entry, issues);

    return issues;
}
