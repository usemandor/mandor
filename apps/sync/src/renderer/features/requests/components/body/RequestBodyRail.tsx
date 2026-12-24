import { useMessages } from '@mandor/i18n';
import type { RequestBodyType } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import {
    EditorRail,
    EditorRailButton,
    EditorRailPalette,
    EditorRailRule,
    offWhenBlank,
    type CodeEditorHandle,
} from '@mandor/ui';
import type { RefObject } from 'react';

import type { Generation } from '../../hooks/useBodySchemaGeneration.js';
import {
    BEAUTIFIES,
    BODY_TYPE_GROUPS,
    BODY_TYPE_ICONS,
    BODY_TYPE_KEYS,
    bodyTypeOf,
    writesText,
} from './body-kinds.js';

type RequestBodyRailProps = {
    /** The editor of the text of the body, which lays it out when its kind has a layout. */
    editor: RefObject<CodeEditorHandle | null>;
    /** The body the schema asks for, or nothing for a body that has none to ask. */
    generation?: Generation | undefined;
    onTypeChange: (type: RequestBodyType) => void;
    /** The text of the body, empty for a kind that is not written. */
    text: string;
    type: RequestBodyType;
};

type BodyToolsProps = Pick<RequestBodyRailProps, 'editor' | 'generation' | 'text' | 'type'>;

/**
 * What can be done to the text of a body: lay it out, or write it anew from its schema. A body
 * that is filled in a table or points to a file has no text, so its rail ends at the kind; and a
 * text with neither action draws no line that would part nothing.
 */
function BodyTools({ editor, generation, text, type }: BodyToolsProps) {
    const labels = useMessages('requests');
    const words = useMessages('editor');
    const formats = BEAUTIFIES[type];
    const generates = generation !== undefined;

    if (!writesText(type) || (!formats && !generates)) {
        return null;
    }

    return (
        <>
            <EditorRailRule />
            <BodyFormat
                editor={editor}
                label={words('format')}
                off={offWhenBlank(text, words('formatOffBlank'))}
                shown={formats}
            />
            <BodyGenerate generation={generation} label={labels('generateFromSchema')} />
        </>
    );
}

type BodyFormatProps = {
    editor: RefObject<CodeEditorHandle | null>;
    label: string;
    off: string | undefined;
    shown: boolean;
};

function BodyFormat({ editor, label, off, shown }: BodyFormatProps) {
    if (!shown) {
        return null;
    }

    return (
        <EditorRailButton
            icon="format"
            label={label}
            off={off}
            onClick={() => {
                // The layout is the editor's to run; the rail never waits for it.
                fireAndForget(editor.current?.run('format'));
            }}
        />
    );
}

type BodyGenerateProps = { generation: Generation | undefined; label: string };

function BodyGenerate({ generation, label }: BodyGenerateProps) {
    if (generation === undefined) {
        return null;
    }

    return (
        <EditorRailButton
            icon="generate"
            label={label}
            off={generation.off}
            onClick={generation.run}
        />
    );
}

/**
 * The rail beside the body of a request: the kind it is, picked from one list grouped by family,
 * and under it what can be done to its text. The button shows the kind chosen, and its tooltip
 * names it.
 */
export function RequestBodyRail({
    editor,
    generation,
    onTypeChange,
    text,
    type,
}: RequestBodyRailProps) {
    const labels = useMessages('requests');
    const words = useMessages('editor');

    return (
        <EditorRail label={words('rail')}>
            <EditorRailPalette
                detail={labels(BODY_TYPE_KEYS[type])}
                groups={BODY_TYPE_GROUPS.map((group) => ({
                    label: labels(group.key),
                    options: group.types.map((each) => ({
                        icon: BODY_TYPE_ICONS[each],
                        label: labels(BODY_TYPE_KEYS[each]),
                        value: each,
                    })),
                }))}
                icon={BODY_TYPE_ICONS[type]}
                label={labels('bodyType')}
                onValueChange={(value) => {
                    const next = bodyTypeOf(value);

                    if (next !== undefined) {
                        onTypeChange(next);
                    }
                }}
                value={type}
            />
            <BodyTools editor={editor} generation={generation} text={text} type={type} />
        </EditorRail>
    );
}
