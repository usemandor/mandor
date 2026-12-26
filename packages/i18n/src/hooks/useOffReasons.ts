import { useMemo } from 'react';

import { useMessages } from './useMessages.js';

/** The reason by what the text offers; a text that is ready gives none. */
type ReasonByState = Readonly<Record<'blank' | 'broken' | 'ready', string | undefined>>;

/** Why an action of an editor is off, as its tooltip says it in both apps. */
type OffReasons = {
    /** A generation that reads the body of a request or of an answer. */
    body: ReasonByState;
    /** The layout of a text that says nothing. */
    format: string;
    /** A generation that reads the payload of a message. */
    payload: ReasonByState;
    /** A generation that reads a schema. */
    schema: ReasonByState;
};

export function useOffReasons(): OffReasons {
    const words = useMessages('editor');

    return useMemo(
        () => ({
            body: {
                blank: words('bodyOffBlank'),
                broken: words('bodyOffBroken'),
                ready: undefined,
            },
            format: words('formatOffBlank'),
            payload: {
                blank: words('payloadOffBlank'),
                broken: words('payloadOffBroken'),
                ready: undefined,
            },
            schema: {
                blank: words('schemaOffBlank'),
                broken: words('schemaOffBroken'),
                ready: undefined,
            },
        }),
        [words],
    );
}
