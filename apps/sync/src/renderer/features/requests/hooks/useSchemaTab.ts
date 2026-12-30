import { useMessages, useOffReasons } from '@mandor/i18n';
import { useCalledSchema } from '@mandor/models';
import { useKeepTab } from '@mandor/shell';
import { useDraftState, useToast } from '@mandor/ui';
import { keepingStrictness, payloadState } from '@mandor/validate';

import { generatedSchema } from '../lib/example-schema.js';
import type { ExampleSchemaTab } from '../components/examples/ExampleSchema.js';

/** The answer whose schema the tab writes: its expected body, its schema and where it is kept. */
export type SchemaSubject = {
    body: string;
    onSchema: (text: string) => void;
    schema: string | undefined;
};

/**
 * What the Schema tab of an answer needs: the text of its schema, and the two ways to change it —
 * typing, and writing it from the expected body. A body that is not JSON has no schema to write,
 * and the tab says so without blocking. Writing it again keeps the options the schema had: they
 * were chosen, not inferred. `owner` names whose answer it is.
 */
export function useSchemaTab(owner: string, subject: SchemaSubject): ExampleSchemaTab {
    const labels = useMessages('requests');
    const { notify } = useToast();
    const keep = useKeepTab();
    const off = useOffReasons();
    const bodyRead = useDraftState(payloadState, subject.body, owner);
    const judged = useCalledSchema(subject.schema);

    function change(text: string): void {
        // An edited schema is no longer a look the next click replaces.
        keep();
        subject.onSchema(text);
    }

    return {
        generateOff: off.body[bodyRead],
        onChange: change,
        onGenerate: () => {
            const text = generatedSchema(subject.body);

            if (text === null) {
                notify({ title: labels('exampleSchemaNotJson'), tone: 'warning' });

                return;
            }

            change(keepingStrictness(subject.schema ?? '', text));
        },
        text: subject.schema,
        unproven: subject.schema !== undefined && !judged.whole,
    };
}
