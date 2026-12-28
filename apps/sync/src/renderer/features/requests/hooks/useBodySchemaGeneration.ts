import { useMessages, useOffReasons } from '@mandor/i18n';
import { useCalledSchema } from '@mandor/models';
import type { RequestItem } from '@mandor/schema';
import { useDraftState, useToast } from '@mandor/ui';
import {
    applyGeneratedPayload,
    applyGeneratedSchema,
    payloadState,
    schemaOfDraft,
    schemaState,
    withSchemaToValue,
} from '@mandor/validate';

/** One generation as its button takes it: what it runs, and why it is off when it has nothing. */
export type Generation = { off: string | undefined; run: () => void };

type BodySchemaGeneration = {
    /** The body the schema asks for, or nothing while the body is not json. */
    generateBody: Generation | undefined;
    /** The schema the body tells, or nothing while the body is not json. */
    generateSchema: Generation | undefined;
};

/**
 * The two generations between the body of a request and its schema, each under the protection
 * the messages of Realtime carry: what holds work of the user's own is replaced only once they
 * say so. Only a json body has a shape to infer and one to be written. `resource` is the request.
 */
export function useBodySchemaGeneration(
    request: RequestItem,
    onChange: (changes: Partial<RequestItem>) => void,
    resource: string,
): BodySchemaGeneration {
    const words = useMessages('editor');
    const off = useOffReasons();
    const toast = useToast();
    const { body } = request;
    const schema = request.bodySchema ?? '';
    const content = 'content' in body ? body.content : '';
    // What a body is written from, with the models it calls inside; what is replaced is `schema`.
    const judged = useCalledSchema(schema).text;
    const schemaRead = useDraftState(schemaState, judged, resource);
    const bodyRead = useDraftState(payloadState, content, resource);

    if (body.type !== 'json') {
        return { generateBody: undefined, generateSchema: undefined };
    }

    const ask = { notify: toast.notify, words };

    function generateSchema(): void {
        applyGeneratedSchema({
            apply: (generated) => {
                onChange({ bodySchema: generated });
            },
            ask,
            generated: schemaOfDraft(content),
            payload: content,
            schema,
        });
    }

    function generateBody(): void {
        // The button is off by what was read at the last pause; the click reads the text now.
        if (schemaState(judged) !== 'ready') {
            return;
        }

        withSchemaToValue((schemaToValue) => {
            applyGeneratedPayload({
                apply: (generated) => {
                    onChange({ body: { content: generated, type: 'json' } });
                },
                ask,
                generated: schemaToValue(judged),
                payload: content,
                schema: judged,
            });
        });
    }

    return {
        generateBody: { off: off.schema[schemaRead], run: generateBody },
        generateSchema: { off: off.body[bodyRead], run: generateSchema },
    };
}
