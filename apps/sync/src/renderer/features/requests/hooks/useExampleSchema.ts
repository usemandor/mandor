import type { ExampleSchemaTab } from '../components/examples/ExampleSchema.js';
import { editExampleSchema } from '../lib/example-draft-write.js';
import type { ExampleView } from './useExample.js';
import { useSchemaTab } from './useSchemaTab.js';

/** The Schema tab of an example of a request, written into its draft. */
export function useExampleSchema(
    resource: string,
    view: ExampleView | undefined,
): ExampleSchemaTab {
    return useSchemaTab(resource, {
        body: view?.example.body ?? '',
        onSchema: (text) => {
            editExampleSchema(resource, text);
        },
        schema: view?.example.schema,
    });
}
