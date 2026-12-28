import { useMessages, useSchemaWords } from '@mandor/i18n';
import { useModelReferences, UseModelButton } from '@mandor/models';
import type { SchemaIssue } from '@mandor/validate';
import {
    EditorRailPalette,
    SchemaNote,
    SchemaPane,
    type EditorOptions,
    type SchemaPaneHandle,
} from '@mandor/ui';
import { useRef, type PropsWithChildren } from 'react';

import { useUncheckedNote } from './hooks/useUncheckedNote.js';
import { LentBar } from './LentBar.js';

/**
 * The schema an answer answers to: the one of the example it stands for, among those of the
 * status that came, and the ways to change it in place.
 */
export type AnswerSchema = {
    /** The key of the example the schema is read from and written to. */
    chosen: string;
    /** The examples of the status that came, best fit first: any of them can be chosen instead. */
    examples: readonly { key: string; level?: string | undefined; name: string }[];
    /** The chosen one is written on a level above: its schema is read here and not typed. */
    lent?: { level: string; onWriteOwn: () => void } | undefined;
    /** Why the body of the answer gives nothing to write a schema from. */
    generateOff?: string | undefined;
    /** The rules of the schema the answer broke. */
    issues: readonly SchemaIssue[];
    /** The body of the answer did not arrive whole, so no rule was set against it. */
    incomplete?: boolean | undefined;
    /** The body of the answer, read for what came where a rule broke. */
    judged: string;
    /** What is said of the models of the schema that could not be judged by. */
    modelNote?: string | undefined;
    /** Nothing says the answer keeps the schema: part of it was not set against the body. */
    unproven?: boolean | undefined;
    /** Who owns the text: the schema of the example is one document in every view of it. */
    modelKey: string;
    onChange: (text: string) => void;
    onChoose: (key: string) => void;
    /** Writes the schema from the body of the answer. */
    onGenerate: () => void;
    /** The schema as text; empty while the example has none. */
    text: string;
    /** The schema could not be applied to the body of the answer: it says neither way. */
    unapplied?: boolean | undefined;
    /** The body of the answer was not read, so no rule was set against it. */
    unread?: boolean | undefined;
};

type ResponseSchemaProps = AnswerSchema & {
    /** The status that came, which chose the examples. */
    status: number;
};

type ExampleChoiceProps = Pick<AnswerSchema, 'chosen' | 'examples' | 'onChoose'>;

/**
 * The example the schema is read from, among those of the status that came. With one example
 * there is nothing to choose, and the rail draws no button for it.
 */
function ExampleChoice({ chosen, examples, onChoose }: ExampleChoiceProps) {
    const labels = useMessages('requests');
    const named = ({ level, name }: AnswerSchema['examples'][number]): string =>
        level === undefined ? name : `${name} · ${labels('requestResponsesFrom', { name: level })}`;

    if (examples.length < 2) {
        return null;
    }

    return (
        <EditorRailPalette
            detail={examples.filter(({ key }) => key === chosen).map(named)[0]}
            groups={[
                {
                    label: labels('responseSchemaExample'),
                    options: examples.map((example) => ({
                        icon: 'schema',
                        label: named(example),
                        value: example.key,
                    })),
                },
            ]}
            icon="schema"
            label={labels('responseSchemaExample')}
            onValueChange={onChoose}
            value={chosen}
        />
    );
}

const OPTIONS: EditorOptions = { lineNumbers: 'on', wordWrap: 'on' };
const LENT_OPTIONS: EditorOptions = { ...OPTIONS, readOnly: true };

/**
 * The schema an answer answers to, edited where it is read: the text is the schema of the
 * example the answer stands for, and what is typed is that example's draft. The rail offers
 * the examples of the status; under the editor, the rules the answer broke, each
 * a click from where it is written.
 */
export function ResponseSchema({
    chosen,
    examples,
    generateOff,
    incomplete,
    issues,
    judged,
    lent,
    modelKey,
    modelNote,
    onChange,
    onChoose,
    onGenerate,
    status,
    text,
    unapplied,
    unread,
}: ResponseSchemaProps) {
    const labels = useMessages('requests');
    const schemaWords = useSchemaWords();
    const unchecked = useUncheckedNote({ incomplete, model: modelNote, unapplied, unread });
    const options = useModelReferences(lent === undefined ? OPTIONS : LENT_OPTIONS);
    const pane = useRef<SchemaPaneHandle>(null);

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="response-schema">
            <Lent lent={lent} />
            <SchemaNote>{unchecked}</SchemaNote>
            <SchemaPane
                editor={{ key: modelKey, language: 'json', onValueChange: onChange, value: text }}
                issues={schemaWords.issues(
                    labels('exampleSchemaReceived', { status: String(status) }),
                    issues,
                )}
                judged={judged}
                labels={{
                    ...schemaWords.pane,
                    editor: labels('exampleSchemaEditor'),
                    generate: labels('generateFromResponse'),
                    // What rewrites the text has nothing to write on one read from above.
                    ...(lent !== undefined && { format: undefined, settings: undefined }),
                }}
                generateOff={generateOff}
                onGenerate={lent === undefined ? onGenerate : undefined}
                options={options}
                ref={pane}
            >
                <WhileOwn lent={lent}>
                    <UseModelButton
                        editorOf={() => pane.current?.editor ?? null}
                        onChange={onChange}
                        text={text}
                    />
                </WhileOwn>
                <ExampleChoice chosen={chosen} examples={examples} onChoose={onChoose} />
            </SchemaPane>
        </div>
    );
}

function Lent({ lent }: Pick<AnswerSchema, 'lent'>) {
    if (lent === undefined) {
        return null;
    }

    return <LentBar {...lent} />;
}

/** What writes into the schema is offered only on one of the request's own. */
function WhileOwn({ children, lent }: PropsWithChildren<Pick<AnswerSchema, 'lent'>>) {
    if (lent !== undefined) {
        return null;
    }

    return children;
}
