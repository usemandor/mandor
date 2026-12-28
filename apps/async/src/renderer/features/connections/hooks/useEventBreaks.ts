import { useCalledSchema } from '@mandor/models';
import type { MessagePayloadType } from '@mandor/schema';
import { useSchemaChecker, useSettledValue } from '@mandor/ui';
import { useMemo } from 'react';

import type { ComposerEvent } from '../../../events/composer-events-store.js';
import { eventVerdict, type PayloadBreaks } from '../../../outbound/schema-verdict.js';

/** What the payload of the event held breaks of its schema, read once the typing pauses. */
export function useEventBreaks(
    event: ComposerEvent | undefined,
    payloadType: MessagePayloadType,
): PayloadBreaks {
    const checked = useSchemaChecker();
    // Parsing a payload of megabytes at every key lagged the typing.
    const settled = useSettledValue(event, event?.eventResource ?? '');
    const judged = useCalledSchema(settled?.schema);

    const broken = useMemo(() => {
        const read = settled === undefined ? undefined : { ...settled, schema: judged.text };

        return checked ? eventVerdict(read, payloadType) : [];
    }, [checked, judged.text, payloadType, settled]);

    return { broken, unchecked: judged.unchecked, whole: judged.whole };
}
