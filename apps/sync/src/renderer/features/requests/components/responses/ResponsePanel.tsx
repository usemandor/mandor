import { useMessages } from '@mandor/i18n';
import {
    ResponseReadingSide,
    responseNameOf,
    useResponseAnswer,
    type ItemUse,
    type ResponseAnswer,
} from '@mandor/models';
import { useKeepTab, useResourceSection, useTab } from '@mandor/shell';
import { Card, SplitHalf, SplitPane, useRemembered } from '@mandor/ui';

import { useSchemaTab } from '../../hooks/useSchemaTab.js';
import { ExampleResponse } from '../examples/ExampleResponse.js';
import { answerOfExample } from '../../lib/settle-shared.js';

type ResponsePanelProps = {
    onOpenItem: (use: ItemUse) => string | undefined;
    unwrittenMarks: Readonly<Record<string, string>>;
};

/** A shared response on two cards: what it answers, and who calls it. */
export function ResponsePanel({ onOpenItem, unwrittenMarks }: ResponsePanelProps) {
    const { resource } = useTab();
    const labels = useMessages('requests');
    const words = useMessages('models');
    const [split, setSplit] = useRemembered('response-split', 65);
    const { answer, write } = useResponseAnswer(resource);

    if (answer === undefined) {
        return null;
    }

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="response-panel">
            <SplitPane
                className="min-h-0 flex-1"
                direction="fit"
                gap="gutter"
                label={labels('resizeSplit')}
                onValueChange={setSplit}
                value={split}
            >
                <SplitHalf className="h-full min-h-0">
                    <Card aria-label={labels('responseLabel')}>
                        <ResponseEditor answer={answer} onChange={write} />
                    </Card>
                </SplitHalf>
                <SplitHalf className="h-full min-h-0">
                    <Card aria-label={words('uses')}>
                        <ResponseReadingSide
                            onOpenFolder={() => undefined}
                            onOpenItem={onOpenItem}
                            unwrittenMarks={unwrittenMarks}
                        />
                    </Card>
                </SplitHalf>
            </SplitPane>
        </div>
    );
}

type ResponseEditorProps = { answer: ResponseAnswer; onChange: (next: ResponseAnswer) => void };

/** The editor of an example, writing into the shared response of the tab. */
function ResponseEditor({ answer, onChange }: ResponseEditorProps) {
    const { resource } = useTab();
    const keep = useKeepTab();
    const [section, setSection] = useResourceSection(resource, 'body', 'example');
    const schema = useSchemaTab(resource, {
        body: answer.body,
        onSchema: (text) => {
            onChange({ ...answer, schema: text });
        },
        schema: answer.schema,
    });

    return (
        <ExampleResponse
            example={{ name: responseNameOf(resource), ...answer }}
            modelKey={resource}
            onChange={(next) => {
                // What was edited is no longer a look the next click replaces.
                keep();
                onChange(answerOfExample(next));
            }}
            onSection={setSection}
            schema={schema}
            section={section}
        />
    );
}
