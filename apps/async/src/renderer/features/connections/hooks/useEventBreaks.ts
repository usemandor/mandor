import { useCalledSchema } from '@mandor/models';
import type { MessagePayloadType } from '@mandor/schema';
import { useSchemaChecker, useSettledValue } from '@mandor/ui';
import type { TemplateIssue } from '@mandor/validate';
import { useMemo } from 'react';

import type { ComposerEvent } from '../../../events/composer-events-store.js';
import { eventVerdict } from '../../../outbound/schema-verdict.js';

/** What the payload of the event held breaks of its schema, read once the typing pauses. */
export function useEventBreaks(
    event: ComposerEvent | undefined,
    payloadType: MessagePayloadType,
): TemplateIssue[] {
    const checked = useSchemaChecker();
    // Parsing a payload of megabytes at every key lagged the typing.
    const settled = useSettledValue(event, event?.eventResource ?? '');
    const judged = useCalledSchema(settled?.schema);

    return useMemo(() => {
        const read = settled === undefined ? undefined : { ...settled, schema: judged };

        return checked ? eventVerdict(read, payloadType) : [];
    }, [checked, judged, payloadType, settled]);
}
