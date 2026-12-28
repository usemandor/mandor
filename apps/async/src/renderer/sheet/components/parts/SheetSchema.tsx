import { useMessages } from '@mandor/i18n';
import { useModelReferences } from '@mandor/models';
import type { EditorOptions } from '@mandor/ui';
import type { SchemaField } from '@mandor/validate';

import { SheetCode } from './SheetCode.js';
import { SheetFields } from './SheetFields.js';

type SheetSchemaProps = {
    /** The properties it declares; nothing for a schema that is shown as written. */
    fields: readonly SchemaField[] | null;
    modelKey: string;
    text: string;
};

const PLAIN: EditorOptions = {};

/** The schema as a table of its fields, or as its text when it declares none to tabulate. */
export function SheetSchema({ fields, modelKey, text }: SheetSchemaProps) {
    const messages = useMessages('messages');
    const options = useModelReferences(PLAIN);

    if (fields === null) {
        return (
            <SheetCode
                label={messages('schemaEditor')}
                language="jsonc"
                modelKey={modelKey}
                options={options}
                value={text}
            />
        );
    }

    return <SheetFields fields={fields} />;
}
