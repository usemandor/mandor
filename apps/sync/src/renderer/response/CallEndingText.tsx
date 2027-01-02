import { statusNameOf, type CallEnding } from './lib/call-ending.js';

type CallEndingTextProps = { ending: CallEnding };

/** Why a call ended: its status, and what the server said of it word for word, to read or copy. */
export function CallEndingText({ ending }: CallEndingTextProps) {
    return (
        <div
            className="flex max-h-full shrink-0 flex-col gap-gap-group overflow-auto px-pad-panel py-pad-control"
            data-part="call-ending"
        >
            <p className="text-sm text-text-error">{statusNameOf(ending)}</p>
            <ServerWords message={ending.message} />
        </div>
    );
}

function ServerWords({ message }: { message: string }) {
    if (message === '') {
        return null;
    }

    return (
        <p className="font-mono text-code break-words whitespace-pre-wrap text-text-primary select-text">
            {message}
        </p>
    );
}
