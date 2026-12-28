import { useCalledSchema } from '@mandor/models';
import { useLimitBytes } from '@mandor/prefs';
import { useSchemaChecker, useSettledValue } from '@mandor/ui';
import { useMemo } from 'react';

import { payloadLanguage } from '../../../editor/payload-language.js';
import { schemaVerdict, type PayloadBreaks } from '../../../outbound/schema-verdict.js';
import type { HeldMessage } from '../lib/held-message.js';

/** What the body breaks of its schema, read once the typing pauses. */
export function usePayloadBreaks(message: HeldMessage, resource: string): PayloadBreaks {
    const checked = useSchemaChecker();
    const { payload, payloadType } = message;
    const schema = message.schema ?? '';
    const limit = useLimitBytes('limits.formatMb');
    const json = payloadLanguage(payloadType, payload, limit) === 'jsonc';
    const written = useMemo(() => ({ payload, schema }), [payload, schema]);
    // Parsing a body of megabytes at every key lagged the typing.
    const settled = useSettledValue(written, resource);
    const judged = useCalledSchema(settled.schema);

    const broken = useMemo(
        () =>
            checked
                ? schemaVerdict({
                      payload: settled.payload,
                      payloadType: json ? 'json' : 'text',
                      schema: judged.text,
                  })
                : [],
        [checked, json, judged.text, settled.payload],
    );

    return { broken, unchecked: judged.unchecked, whole: judged.whole };
}
