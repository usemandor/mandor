import { type FileChoices, KeyValueTable, type KeyValueColumns } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import type { Environment, RequestFormField, Variable } from '@mandor/schema';
import { useTabResource } from '@mandor/shell';
import { useRemembered } from '@mandor/ui';

import {
    formFieldsOf,
    formRowsOf,
    pickedColumns,
    shownColumnsOf,
    switchedKinds,
} from '../../lib/form-rows.js';

type RequestFormFieldsProps = {
    environment: Environment | undefined;
    fields: RequestFormField[];
    files: FileChoices;
    onChange: (fields: RequestFormField[]) => void;
    /** The variables a value names and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/** What the reader turned on or off by hand; the rest follows the fields. */
const NOTHING_PICKED: Partial<KeyValueColumns> = {};

/**
 * The fields of a multipart body as the table of pairs: each row says whether it is a text or a
 * file, and may say the type its part is sent as.
 */
export function RequestFormFields({
    environment,
    fields,
    files,
    onChange,
    onVariablesChange,
}: RequestFormFieldsProps) {
    const labels = useMessages('requests');
    const [picked, setPicked] = useRemembered('shown-columns:form', NOTHING_PICKED);
    const columns = shownColumnsOf(picked, fields);
    const rows = formRowsOf(fields);
    const resource = useTabResource();

    return (
        <KeyValueTable
            arrival={{ resource, part: 'fields' }}
            columns={columns}
            environment={environment}
            files={files}
            lines={rows}
            multipart
            onColumnsChange={(next) => {
                setPicked(pickedColumns(picked, columns, next));
            }}
            onLinesChange={(next) => {
                // A column shown because a field carries a type stays while the reader writes in it.
                if (columns.contentType === true && picked.contentType === undefined) {
                    setPicked({ ...picked, contentType: true });
                }

                onChange(formFieldsOf(switchedKinds(next, rows), fields));
            }}
            onVariablesChange={onVariablesChange}
            title={labels('bodyForm')}
            typed={false}
        />
    );
}
