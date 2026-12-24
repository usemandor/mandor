import type { SchemaField } from '@mandor/validate';

import { SheetCode } from './SheetCode.js';
import { SheetFields } from './SheetFields.js';

type SheetSchemaProps = {
    /** The properties it declares; nothing for a schema that is shown as written. */
    fields: readonly SchemaField[] | null;
    modelKey: string;
    text: string;
};

/** The schema as a table of its fields, or as its text when it declares none to tabulate. */
export function SheetSchema({ fields, modelKey, text }: SheetSchemaProps) {
    if (fields === null) {
        return <SheetCode language="jsonc" modelKey={modelKey} value={text} />;
    }

    return <SheetFields fields={fields} />;
}
