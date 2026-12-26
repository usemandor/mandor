import {
    useImperativeHandle,
    useMemo,
    useRef,
    type PropsWithChildren,
    type Ref,
    type RefObject,
} from 'react';

import type { EditorLanguage } from '../../editor/editor-language.js';
import type { EditorOptions, SchemaDocsOf } from '../../editor/editor-options.js';
import type { SchemaIssueList } from '../../editor/schema-issue-list.js';
import { withSchemaWords } from '../../editor/schema-words.js';
import { EditorRail } from '../rail/EditorRail.js';
import { EditorRailButton } from '../rail/EditorRailButton.js';
import { EditorRailFrame } from '../rail/EditorRailFrame.js';
import { offWhenBlank } from '../rail/off-when-blank.js';
import { CodeEditor, type CodeEditorHandle } from './CodeEditor.js';
import { SchemaIssues } from './SchemaIssues.js';
import { SchemaSettings, type SchemaSettingsLabels } from './SchemaSettings.js';

/** What the pane says about itself and its actions. The words belong to whoever mounts it. */
type SchemaPaneLabels = {
    /** What each word of the standard means, said in the suggestions and over the word. */
    docs?: SchemaDocsOf | undefined;
    editor: string;
    /** The words of the format button, which lays the text out; without them the pane has none. */
    format?: string | undefined;
    /** Why the format button is off while nothing is written. */
    formatOff?: string | undefined;
    /** The words of the generate button, which exists only while there is a generation. */
    generate?: string | undefined;
    /** How a reader names the column of buttons beside the editor: the actions of this editor. */
    rail: string;
    /** The words of the options of the schema; without them the pane offers none. */
    settings?: SchemaSettingsLabels | undefined;
    /** Said over a pattern no check reads; a pane that edits no schema has none to say. */
    uncheckedPattern?: string | undefined;
};

/** Its children lead the rail of actions, before them: where the text comes from, say. */
type SchemaPaneProps = PropsWithChildren<{
    /** The document of the mounter, keyed and answered on every change. */
    editor: {
        key: string;
        language: EditorLanguage;
        onValueChange: (value: string) => void;
        value: string;
    };
    /** What the value the schema judges breaks; with nothing broken, the pane lists nothing. */
    issues?: SchemaIssueList | undefined;
    /** The text of the value the schema judges, read for what came where a rule broke. */
    judged?: string | undefined;
    labels: SchemaPaneLabels;
    /** Why the generation has nothing to read right now, which turns its button off. */
    generateOff?: string | undefined;
    /** The generation the pane offers, or nothing when this document has none. */
    onGenerate?: (() => void) | undefined;
    options: EditorOptions;
    /** The mounter's way to the editor, to lay it out from a button of its own. */
    ref?: Ref<SchemaPaneHandle> | undefined;
}>;

/** The editor of a pane, for the mounter that lays it out from a button of its own. */
export type SchemaPaneHandle = {
    readonly editor: CodeEditorHandle | null;
};

/**
 * One editor with its rail of buttons beside it and, docked under it, the rules the value it
 * judges breaks. The pane owns the editor and nothing else: the text is the mounter's, and the
 * generate button asks it for the generation — the pane cannot know where a document comes from
 * or what could be written from it, so whoever mounts the pane decides whether the button is
 * there at all, and whether it is off; the format button knows that from its own text. The options
 * write into the same text, and a broken rule taken from the list is selected in it.
 */
export function SchemaPane({
    children,
    editor,
    generateOff,
    issues,
    judged,
    labels,
    onGenerate,
    options,
    ref,
}: SchemaPaneProps) {
    const editorRef = useRef<CodeEditorHandle>(null);
    const { docs, uncheckedPattern } = labels;
    const checked = useMemo(
        () => withSchemaWords(options, { docs, uncheckedPattern }),
        [docs, options, uncheckedPattern],
    );

    useImperativeHandle(ref, () => ({
        get editor() {
            return editorRef.current;
        },
    }));

    return (
        <div className="flex h-full min-h-0 flex-col items-stretch" data-part="schema-pane">
            <SchemaIssues
                issues={issues}
                judged={judged}
                onPick={(issue) => {
                    editorRef.current?.selectPointer(issue.schemaPath);
                }}
                schema={editor.value}
            >
                <EditorRailFrame>
                    <div className="h-full min-h-0 min-w-0" data-part="schema-pane-editor">
                        <CodeEditor
                            labels={labels}
                            language={editor.language}
                            modelKey={editor.key}
                            onValueChange={editor.onValueChange}
                            options={checked}
                            ref={editorRef}
                            value={editor.value}
                        />
                    </div>
                    <EditorRail label={labels.rail}>
                        {children}
                        <PaneFormat
                            editor={editorRef}
                            label={labels.format}
                            off={offWhenBlank(editor.value, labels.formatOff)}
                        />
                        <PaneGenerate
                            label={labels.generate}
                            off={generateOff}
                            onGenerate={onGenerate}
                        />
                        <PaneSettings editor={editor} labels={labels.settings} />
                    </EditorRail>
                </EditorRailFrame>
            </SchemaIssues>
        </div>
    );
}

type PaneFormatProps = {
    editor: RefObject<CodeEditorHandle | null>;
    label: SchemaPaneLabels['format'];
    off: string | undefined;
};

function PaneFormat({ editor, label, off }: PaneFormatProps) {
    if (label === undefined) {
        return null;
    }

    return (
        <EditorRailButton
            icon="format"
            label={label}
            off={off}
            onClick={() => {
                // The layout is the editor's to run; the pane never waits for it.
                void editor.current?.run('format');
            }}
        />
    );
}

type PaneSettingsProps = {
    editor: SchemaPaneProps['editor'];
    labels: SchemaPaneLabels['settings'];
};

function PaneSettings({ editor, labels }: PaneSettingsProps) {
    if (labels === undefined) {
        return null;
    }

    return <SchemaSettings labels={labels} onChange={editor.onValueChange} text={editor.value} />;
}

type PaneGenerateProps = {
    label: SchemaPaneLabels['generate'];
    off: string | undefined;
    onGenerate: SchemaPaneProps['onGenerate'];
};

function PaneGenerate({ label, off, onGenerate }: PaneGenerateProps) {
    if (onGenerate === undefined || label === undefined) {
        return null;
    }

    return <EditorRailButton icon="generate" label={label} off={off} onClick={onGenerate} />;
}
