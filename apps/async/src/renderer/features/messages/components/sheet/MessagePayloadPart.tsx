import { useEditorIssueMessage, useMessages } from '@mandor/i18n';
import type { MessageItem } from '@mandor/schema';
import { schemaLintOf, type CodeEditorHandle, type EditorOptions } from '@mandor/ui';
import { useMemo, type Ref } from 'react';

import { payloadLanguage } from '../../../../editor/payload-language.js';
import { SheetCode } from '../../../../sheet/components/parts/SheetCode.js';

type MessagePayloadPartProps = {
    message: MessageItem;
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
    const { schema } = message;
    const options = useMemo<EditorOptions>(() => {
        const schemaLint = schemaLintOf(schema);

        return { translate: issueMessage, ...(schemaLint === undefined ? {} : { schemaLint }) };
    }, [issueMessage, schema]);

    return (
        <SheetCode
            label={sheet('messageEditor')}
            language={payloadLanguage(message.payloadType, message.payload)}
            modelKey={`message-payload-${resource}`}
            onChange={writing ? onChange : undefined}
            options={options}
            ref={ref}
            value={message.payload}
        />
    );
}
