import { useMessages } from '@mandor/i18n';
import type { SchemaField } from '@mandor/validate';

type SheetFieldsProps = {
    fields: readonly SchemaField[];
};

/** The properties of the schema as a table: name, type, whether it is owed and what it is. */
export function SheetFields({ fields }: SheetFieldsProps) {
    const sheet = useMessages('sheet');

    return (
        <ul aria-label={sheet('fields')} data-part="sheet-rows">
            {fields.map((field) => (
                <Field field={field} key={field.name} />
            ))}
        </ul>
    );
}

function Field({ field }: { field: SchemaField }) {
    const sheet = useMessages('sheet');

    return (
        <li data-part="sheet-field">
            <span className="truncate font-mono text-text-info">{field.name}</span>
            <span className="truncate font-mono text-text-success">{field.type}</span>
            <span className="text-xs text-text-secondary" data-part="sheet-required">
                {field.required ? sheet('required') : ''}
            </span>
            <span className="truncate">{field.description}</span>
        </li>
    );
}
