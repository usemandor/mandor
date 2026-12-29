import type { ScriptEntry } from '@mandor/schema';
import type { ScriptContext } from '@mandor/script';
import type { CodeEditorHandle } from '@mandor/ui';
import type { Ref } from 'react';

import { useScriptApproval, type ScriptPlace } from '../../hooks/useScriptApproval.js';
import { ScriptEditor } from './ScriptEditor.js';
import { ScriptTrustBand } from './ScriptTrustBand.js';

type EventScriptProps = {
    /** What the editor completes with: what the place knows. */
    context: ScriptContext;
    entry: ScriptEntry | undefined;
    /** Who owns the text: two views of one place share its document. */
    modelKey: string;
    /** Where the script sits and what runs it, which is what an approval is kept by. */
    place: ScriptPlace;
    ref?: Ref<CodeEditorHandle> | undefined;
    /** The script with the text typed; the switch stays as the person set it. */
    onChange: (entry: ScriptEntry) => void;
};

/**
 * The script of one moment, as text: the editor, and above it the band of a text that would not
 * run as it is, which stays readable and editable. Typing the text tells main what is on screen,
 * so the band follows the keys and not the disk.
 */
export function EventScript(props: EventScriptProps) {
    const { context, entry, modelKey, place, ref, onChange } = props;
    const source = entry?.source ?? '';
    const trust = useScriptApproval(place, modelKey, source);

    return (
        <div className="flex h-full min-h-0 flex-col gap-gap-control" data-part="event-script">
            <ScriptTrustBand
                onApprove={trust.approve}
                source={source}
                status={trust.status}
                workspaceId={place.workspaceId}
            />
            <ScriptEditor
                context={context}
                event={place.event}
                modelKey={modelKey}
                onChange={(next) => {
                    if (next === source) {
                        return;
                    }

                    trust.typed(next);
                    onChange({ ...entry, source: next });
                }}
                ref={ref}
                value={source}
            />
        </div>
    );
}
