import { useEditorIssueMessage, useMessages } from '@mandor/i18n';
import { useCalledSchema } from '@mandor/models';
import type { RequestExample } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import {
    CodeEditor,
    EditorRail,
    EditorRailButton,
    EditorRailFrame,
    Tabs,
    TabsList,
    TabsPanel,
    TabsStrip,
    TabsTab,
    offWhenBlank,
    schemaLintOf,
    type CodeEditorHandle,
    type EditorLanguage,
    type EditorOptions,
} from '@mandor/ui';
import { useMemo, useRef, type RefObject } from 'react';

import {
    isWhole,
    violationsAgainst,
    type ExampleComparison,
} from '../../lib/compare/compare-example.js';
import type { ExampleReview } from '../../hooks/useExampleReview.js';
import type { SendEntry } from '../../responses.slice.js';
import { bodyShownOf } from '../../lib/example-body-shown.js';
import {
    expectedCookiesOf,
    expectedHeadersOf,
    withExpectedCookies,
    withExpectedHeaders,
} from '../../lib/expected-lines.js';
import { exampleLanguageOf } from '../../lib/example-language.js';
import { ExampleDiff } from './ExampleDiff.js';
import { ExampleDiffMark } from './ExampleDiffMark.js';
import { ExampleExpectedTable } from './ExampleExpectedTable.js';
import { ExampleSchema, type ExampleSchemaTab } from './ExampleSchema.js';
import { ExampleStatusPicker } from './ExampleStatusPicker.js';

type ExampleResponseProps = {
    /** How the answer of the last send differs from the example; `undefined` until one came. */
    comparison: ExampleComparison | undefined;
    /** Where the last send of the example stands. */
    entry: SendEntry;
    example: RequestExample;
    /** Who owns the text: the document of the body is shared by every view of the example. */
    modelKey: string;
    onChange: (example: RequestExample) => void;
    onSection: (section: string) => void;
    /** What a person does with the differences the last send showed. */
    review: ExampleReview;
    /** The schema of the status of the example, which the strip shows beside its headers. */
    schema: ExampleSchemaTab;
    /** The tab of the strip that is open. */
    section: string;
};

const OPTIONS: EditorOptions = { lineNumbers: 'on', wordWrap: 'on' };

/**
 * The answer an example promises, in the shape of the answer a send brings: its body and the
 * cookies and headers it declares, all written here. The status it stands for sits at the end of
 * the strip, where the summary of a real answer would be. The body is checked against the schema
 * of that status while it is written, as any answer would be.
 */
export function ExampleResponse({
    comparison,
    entry,
    example,
    modelKey,
    onChange,
    onSection,
    review,
    schema,
    section,
}: ExampleResponseProps) {
    const labels = useMessages('requests');
    const words = useMessages('editor');
    const editor = useRef<CodeEditorHandle>(null);
    const language = exampleLanguageOf(example.contentType);
    const broken = violationsAgainst(comparison, schema.text).length;
    /** A tab is filled for what holds: of what was not read or not checked, nothing does. */
    const known = isWhole(comparison) && schema.unproven !== true;
    const issueMessage = useEditorIssueMessage();
    const judged = useCalledSchema(schema.text);
    /** The editor compares these by identity: a new object each render would rebuild it. */
    const bodyOptions = useMemo<EditorOptions>(
        () => ({ ...OPTIONS, schemaLint: schemaLintOf(judged.text), translate: issueMessage }),
        [issueMessage, judged.text],
    );

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="example-response">
            <div className="min-h-0 flex-1">
                <Tabs name="example" onValueChange={onSection} value={section}>
                    <TabsStrip>
                        <TabsList label={labels('exampleSections')}>
                            <TabsTab
                                broken={broken > 0}
                                filled={schema.text !== undefined && broken === 0 && known}
                                label={labels('exampleSchema')}
                                value="schema"
                            />
                            <TabsTab label={labels('body')} value="body" />
                            <TabsTab
                                count={example.cookies?.length ?? 0}
                                label={labels('cookies')}
                                value="cookies"
                            />
                            <TabsTab
                                count={example.headers?.length ?? 0}
                                label={labels('headers')}
                                value="headers"
                            />
                            <TabsTab
                                filled={comparison?.count === 0 && known}
                                label={labels('exampleDiff')}
                                value="diff"
                            >
                                <ExampleDiffMark comparison={comparison} entry={entry} />
                            </TabsTab>
                        </TabsList>
                        <ExampleStatusPicker
                            onChange={(status) => {
                                onChange({ ...example, status });
                            }}
                            value={example.status}
                        />
                    </TabsStrip>
                    <TabsPanel value="body">
                        <EditorRailFrame>
                            <CodeEditor
                                labels={{ editor: labels('exampleBody') }}
                                language={language}
                                modelKey={modelKey}
                                onValueChange={(body) => {
                                    onChange({ ...example, body });
                                }}
                                options={bodyOptions}
                                ref={editor}
                                value={bodyShownOf(example.body, language)}
                            />
                            <EditorRail label={words('rail')}>
                                <BodyFormat
                                    editor={editor}
                                    language={language}
                                    text={example.body}
                                />
                            </EditorRail>
                        </EditorRailFrame>
                    </TabsPanel>
                    <TabsPanel value="cookies">
                        <ExampleExpectedTable
                            onWrite={(rows) => {
                                onChange(withExpectedCookies(example, rows));
                            }}
                            rows={expectedCookiesOf(example)}
                            scope={modelKey}
                            title={labels('cookies')}
                        />
                    </TabsPanel>
                    <TabsPanel value="headers">
                        <ExampleExpectedTable
                            noted
                            onWrite={(rows) => {
                                onChange(withExpectedHeaders(example, rows));
                            }}
                            rows={expectedHeadersOf(example)}
                            scope={modelKey}
                            title={labels('headers')}
                        />
                    </TabsPanel>
                    <TabsPanel value="schema">
                        <ExampleSchema
                            {...schema}
                            comparison={comparison}
                            modelKey={modelKey}
                            status={example.status}
                        />
                    </TabsPanel>
                    <TabsPanel value="diff">
                        <ExampleDiff
                            comparison={comparison}
                            entry={entry}
                            example={example}
                            onAccept={review.accept}
                        />
                    </TabsPanel>
                </Tabs>
            </div>
        </div>
    );
}

type BodyFormatProps = {
    editor: RefObject<CodeEditorHandle | null>;
    language: EditorLanguage;
    text: string;
};

/** Lays the text of the body out as its language does; a plain text has no layout. */
function BodyFormat({ editor, language, text }: BodyFormatProps) {
    const words = useMessages('editor');

    if (language === 'plaintext') {
        return null;
    }

    return (
        <EditorRailButton
            icon="format"
            label={words('format')}
            off={offWhenBlank(text, words('formatOffBlank'))}
            onClick={() => {
                // The layout is the editor's to run; the rail never waits for it.
                fireAndForget(editor.current?.run('format'));
            }}
        />
    );
}
