import type { Degradation } from '../resource/degradation.js';
import type { RequestFormField, SendableBody } from '@mandor/schema';

/**
 * The body a document carried, and what had to be given up on the way. A GraphQL body stays one
 * here: the import plan reads the request it sits in as a GraphQL request.
 */
export type BodyMapping = { body: SendableBody; degradations: Degradation[] };

/** One row of a multipart body: the field it becomes, if any, and what was given up for it. */
export type FormRow = { field?: RequestFormField; degradations: Degradation[] };

/** The row of a form that sends text, with what the document said of it. */
export function textRowOf(field: Omit<RequestFormField, 'kind'>): FormRow {
    return { field: { ...field, kind: 'text' }, degradations: [] };
}

/** The form body the rows make: the fields that survived, and every degradation, in order. */
export function formBodyOf(rows: readonly FormRow[]): BodyMapping {
    return {
        body: { type: 'form', fields: rows.flatMap((row) => (row.field ? [row.field] : [])) },
        degradations: rows.flatMap((row) => row.degradations),
    };
}
