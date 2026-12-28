import { useCalledSchema } from '@mandor/models';
import { useLimitBytes } from '@mandor/prefs';
import { useSchemaChecker, useSettledValue } from '@mandor/ui';
import type { TemplateIssue } from '@mandor/validate';
import { useMemo } from 'react';

import { payloadLanguage } from '../../../editor/payload-language.js';
import { schemaVerdict } from '../../../outbound/schema-verdict.js';
import type { HeldMessage } from '../lib/held-message.js';

/** What the body breaks of its schema, read once the typing pauses. */
export function usePayloadBreaks(message: HeldMessage, resource: string): TemplateIssue[] {
    const checked = useSchemaChecker();
    const { payload, payloadType } = message;
    const schema = message.schema ?? '';
    const limit = useLimitBytes('limits.formatMb');
    const json = payloadLanguage(payloadType, payload, limit) === 'jsonc';
    const written = useMemo(() => ({ payload, schema }), [payload, schema]);
    // Parsing a body of megabytes at every key lagged the typing.
    const settled = useSettledValue(written, resource);
    const judged = useCalledSchema(settled.schema);

    return useMemo(
        () =>
            checked
                ? schemaVerdict({
                      payload: settled.payload,
                      payloadType: json ? 'json' : 'text',
                      schema: judged,
                  })
                : [],
        [checked, json, judged, settled.payload],
    );
}
