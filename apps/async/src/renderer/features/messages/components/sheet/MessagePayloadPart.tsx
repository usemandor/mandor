import { useEditorIssueMessage, useMessages } from '@mandor/i18n';
import { useCalledSchema } from '@mandor/models';
import { useLimitBytes } from '@mandor/prefs';
import { schemaLintOf, type CodeEditorHandle, type EditorOptions } from '@mandor/ui';
import { useMemo, type Ref } from 'react';

import { BinaryPayloadNote } from '../../../../editor/BinaryPayloadNote.js';
import { payloadLanguage } from '../../../../editor/payload-language.js';
import { SheetCode } from '../../../../sheet/components/parts/SheetCode.js';
import type { HeldMessage } from '../../lib/held-message.js';

type MessagePayloadPartProps = {
    message: HeldMessage;
    onChange: (payload: string) => void;
    ref: Ref<CodeEditorHandle>;
    resource: string;
    writing: boolean;
};

/** The body of the message, checked against its schema while it is written. */
export function MessagePayloadPart({
    message,
    onChange,
    ref,
    resource,
    writing,
}: MessagePayloadPartProps) {
    const sheet = useMessages('sheet');
    const issueMessage = useEditorIssueMessage();
    const limit = useLimitBytes('limits.formatMb');
    const judged = useCalledSchema(message.schema).text;
    const options = useMemo<EditorOptions>(() => {
        const schemaLint = schemaLintOf(judged);

        return { translate: issueMessage, ...(schemaLint === undefined ? {} : { schemaLint }) };
    }, [issueMessage, judged]);

    return (
        <>
            <SheetCode
                label={sheet('messageEditor')}
                language={payloadLanguage(message.payloadType, message.payload, limit)}
                modelKey={`message-payload-${resource}`}
                onChange={writing ? onChange : undefined}
                options={options}
                ref={ref}
                value={message.payload}
            />
            <BinaryPayloadNote
                encoding={message.binaryEncoding}
                payload={message.payload}
                payloadType={message.payloadType}
            />
        </>
    );
}
