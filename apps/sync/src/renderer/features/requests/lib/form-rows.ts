import type { KeyValueColumns, KeyValueLine } from '@mandor/env';
import type { RequestFormField } from '@mandor/schema';

type Kind = RequestFormField['kind'];

/** A line of the form editor: a line of the table that also says whether its value names a file. */
export type FormFieldRow = KeyValueLine & { kind: Kind };

/** The value of one kind of a field: its text, or the file it names. */
type Held = Partial<Record<Kind, Pick<FormFieldRow, 'local' | 'value'>>>;

/** What each row held while it was of the other kind, to give it back if it turns around again. */
const ASIDE = new WeakMap<RequestFormField, Held>();

/** The other kind each row had, carried beside the row while it travels through the table. */
const HELD = new WeakMap<KeyValueLine, Held>();

/** What a field says beyond its pair, only where it says something. */
function extrasOf(field: RequestFormField | FormFieldRow): Partial<RequestFormField> {
    const { contentType, description, local, meta, required, schema } = field;

    return {
        ...(contentType === undefined || contentType === '' ? {} : { contentType }),
        ...(description === undefined || description === '' ? {} : { description }),
        ...(local === undefined ? {} : { local }),
        ...(meta === undefined ? {} : { meta }),
        ...(required === undefined ? {} : { required }),
        ...(schema === undefined ? {} : { schema }),
    };
}

/** The fields as rows of the table: one identity per position, each with its kind of value. */
export function formRowsOf(fields: readonly RequestFormField[]): FormFieldRow[] {
    return fields.map((field, index) => {
        const row: FormFieldRow = {
            ...extrasOf(field),
            disabled: !field.enabled,
            id: String(index),
            kind: field.kind,
            name: field.key,
            value: field.value,
        };
        const aside = ASIDE.get(field);

        if (aside !== undefined) {
            HELD.set(row, aside);
        }

        return row;
    });
}

/**
 * The rows the table hands back, with the value of each one that changed its kind put aside and
 * the one it had for its new kind in its place: a text is no file name, nor the other way round.
 */
export function switchedKinds(
    next: readonly KeyValueLine[],
    previous: readonly FormFieldRow[],
): FormFieldRow[] {
    return next.map((line) => {
        const before = previous.find((row) => row.id === line.id);
        const kind = line.kind ?? 'text';
        const row: FormFieldRow = { ...line, kind };
        const held = HELD.get(line) ?? (before === undefined ? undefined : HELD.get(before));

        if (before === undefined || before.kind === kind) {
            HELD.set(row, held ?? {});

            return row;
        }

        const turned: FormFieldRow = { ...row, local: undefined, value: '', ...held?.[kind] };

        HELD.set(turned, { ...held, [before.kind]: { local: before.local, value: before.value } });

        return turned;
    });
}

/**
 * The rows the table leaves, back into fields. Whatever a field carries that the table does not
 * draw stays with it, found by the position it was drawn at.
 */
export function formFieldsOf(
    rows: readonly FormFieldRow[],
    previous: readonly RequestFormField[],
): RequestFormField[] {
    return rows.map((row) => {
        const rest: Partial<RequestFormField> = { ...previous[Number(row.id)] };

        delete rest.contentType;
        delete rest.description;
        delete rest.local;
        delete rest.meta;
        delete rest.required;
        delete rest.schema;

        const field: RequestFormField = {
            ...rest,
            ...extrasOf(row),
            enabled: !row.disabled,
            key: row.name,
            kind: row.kind,
            value: row.value,
        };
        const held = HELD.get(row);

        if (held !== undefined) {
            ASIDE.set(field, held);
        }

        return field;
    });
}

/** The columns in force: the ones picked by hand, and the content type when a field has one. */
export function shownColumnsOf(
    picked: Partial<KeyValueColumns>,
    fields: readonly RequestFormField[],
): KeyValueColumns {
    const typed = fields.some((field) => (field.contentType ?? '') !== '');

    return {
        contentType: picked.contentType ?? typed,
        description: picked.description ?? true,
        value: picked.value ?? true,
    };
}

/** What is picked by hand after a change of the columns: only what the reader changed counts. */
export function pickedColumns(
    picked: Partial<KeyValueColumns>,
    shown: KeyValueColumns,
    next: KeyValueColumns,
): Partial<KeyValueColumns> {
    const changed = (['contentType', 'description', 'value'] as const).filter(
        (column) => next[column] !== shown[column],
    );

    return changed.reduce((held, column) => ({ ...held, [column]: next[column] }), picked);
}
