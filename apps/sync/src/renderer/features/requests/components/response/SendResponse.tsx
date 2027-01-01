import { fireAndForget } from '@mandor/shell';
import type { ComponentProps } from 'react';
import { useStore } from 'zustand';

import { HeardContext } from '../../../../response/lib/heard-context.js';
import { ResponsePanel } from '../../../../response/ResponsePanel.js';
import type { AnswerSchema } from '../../../../response/ResponseSchema.js';
import { useHeard } from '../../hooks/useHeard.js';
import { type SendWithResponse, answeredOf } from '../../lib/answered.js';
import { scriptOutputStore } from '../../lib/script-output-store.js';
import { sendWithoutScripts } from '../../lib/send-item.js';
import type { SendEntry } from '../../responses.slice.js';
import { ResponseActions } from './ResponseActions.js';
import { SendAnnouncement } from './SendAnnouncement.js';
import { SendArriving } from './SendArriving.js';
import { SendIdle } from './SendIdle.js';
import { SendStatus } from './SendStatus.js';

type SendResponseProps = {
    entry: SendEntry;
    /** Lets go of the answer of the last send. */
    onClear: () => void;
    resource: string;
    /** The schema of the example the answer stands for, when the request has one of its status. */
    schema?: AnswerSchema | undefined;
};

/**
 * The right half of the request: the answer of the last send once it came, and until then how
 * the send stands. The views of an answer are the same ones the history draws, so what this
 * adds is only where the answer comes from, what can be done with it here, and the schema of
 * the example it stands for. An answer of events is drawn from the moment it starts to arrive.
 */
export function SendResponse({ entry, onClear, resource, schema }: SendResponseProps) {
    const heard = useHeard(entry);

    return (
        <>
            <SendAnnouncement entry={entry} />
            <HeardContext value={heard}>
                <SendHalf entry={entry} onClear={onClear} resource={resource} schema={schema} />
            </HeardContext>
        </>
    );
}

function SendHalf({ entry, onClear, resource, schema }: SendResponseProps) {
    const answered = answeredOf(entry);

    if (answered !== undefined) {
        return (
            <SendAnswer entry={answered} onClear={onClear} resource={resource} schema={schema} />
        );
    }

    if (entry.state === 'idle') {
        return <SendIdle resource={resource} />;
    }

    return <SendMade entry={entry} resource={resource} />;
}

type SendMadeProps = { entry: ComponentProps<typeof SendStatus>['entry']; resource: string };

/** A send with no answer: still on its way, or failed with its ways out. */
function SendMade({ entry, resource }: SendMadeProps) {
    if (entry.state === 'sending') {
        return <SendArriving entry={entry} resource={resource} />;
    }

    return (
        <SendStatus
            entry={entry}
            onSendWithoutScripts={() => {
                fireAndForget(sendWithoutScripts(resource));
            }}
        />
    );
}

type SendAnswerProps = Omit<SendResponseProps, 'entry'> & { entry: SendWithResponse };

/**
 * The answer that came, checked against the schema of the example it stands for, under what the
 * scripts changed on the way and with the cases they checked among its sections. One the send
 * failed on stands under the line that says why, as far as it arrived.
 */
function SendAnswer({ entry, onClear, resource, schema }: SendAnswerProps) {
    const sendId = entry.sendId;
    const tests = useStore(scriptOutputStore, (state) =>
        sendId === undefined ? undefined : state.runs[sendId]?.output?.tests,
    );

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="send-answer">
            <SendStatus entry={entry} />
            <div className="min-h-0 flex-1">
                <ResponsePanel
                    resource={resource}
                    response={entry.response}
                    schema={schema}
                    tests={tests !== undefined && tests.length > 0 ? tests : undefined}
                >
                    <ResponseActions onClear={onClear} response={entry.response} />
                </ResponsePanel>
            </div>
        </div>
    );
}
