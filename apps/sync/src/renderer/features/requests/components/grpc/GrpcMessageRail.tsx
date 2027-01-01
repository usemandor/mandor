import { useMessages } from '@mandor/i18n';
import { fireAndForget } from '@mandor/shell';
import { EditorRail, EditorRailButton, offWhenBlank, type CodeEditorHandle } from '@mandor/ui';
import type { RefObject } from 'react';

type GrpcMessageRailProps = {
    editor: RefObject<CodeEditorHandle | null>;
    /** The example of the message of the method; nothing while the type is not known. */
    example: string | undefined;
    text: string;
    /** Whether the server is yet to be asked for what it serves. */
    unread: boolean;
    onAsk: () => void;
    onExample: (example: string) => void;
};

/** What can be done to the message: lay it out, or write it anew from the type of the method. */
export function GrpcMessageRail({
    editor,
    example,
    onAsk,
    onExample,
    text,
    unread,
}: GrpcMessageRailProps) {
    const words = useMessages('editor');

    return (
        <EditorRail label={words('rail')}>
            <EditorRailButton
                icon="format"
                label={words('format')}
                off={offWhenBlank(text, words('formatOffBlank'))}
                onClick={() => {
                    // The layout is the editor's to run; the rail never waits for it.
                    fireAndForget(editor.current?.run('format'));
                }}
            />
            <ExampleButton example={example} onExample={onExample} />
            <AskButton onAsk={onAsk} shown={unread} />
        </EditorRail>
    );
}

type ExampleButtonProps = {
    example: string | undefined;
    onExample: (example: string) => void;
};

function ExampleButton({ example, onExample }: ExampleButtonProps) {
    const labels = useMessages('grpc');

    if (example === undefined) {
        return null;
    }

    return (
        <EditorRailButton
            icon="generate"
            label={labels('example')}
            onClick={() => {
                onExample(example);
            }}
        />
    );
}

function AskButton({ onAsk, shown }: { onAsk: () => void; shown: boolean }) {
    const labels = useMessages('grpc');

    if (!shown) {
        return null;
    }

    return <EditorRailButton icon="refresh" label={labels('askServer')} onClick={onAsk} />;
}
