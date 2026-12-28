import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { editor } from 'monaco-editor/editor/editor.api.js';
import { useState, type PropsWithChildren } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Disclosure } from '../../src/components/collapsible/Disclosure.js';
import { CodeEditor } from '../../src/components/editor/CodeEditor.js';
import { TitleInput } from '../../src/components/input/TitleInput.js';
import { Tabs } from '../../src/components/tabs/Tabs.js';
import { TabsPanel } from '../../src/components/tabs/TabsPanel.js';
import { tabOfTest } from '../../src/testing/view-memory.js';

/** Two sections and, beside them, a button per section: the strip itself is not what is tested. */
function Strip({ children, name, sections }: PropsWithChildren<StripProps>) {
    const [open, setOpen] = useState(sections[0]);

    return (
        <>
            {sections.map((section) => (
                <button
                    key={section}
                    onClick={() => {
                        setOpen(section);
                    }}
                    type="button"
                >
                    {`${name} ${section}`}
                </button>
            ))}
            <Tabs name={name} onValueChange={setOpen} value={open ?? ''}>
                {children}
            </Tabs>
        </>
    );
}

type StripProps = { name: string; sections: readonly string[] };

const SECTIONS = ['body', 'headers'];

function open(name: string, section: string): void {
    fireEvent.click(screen.getByRole('button', { name: `${name} ${section}` }));
}

function Titled({ label }: { label: string }) {
    return <TitleInput label={label} onCommit={() => Promise.resolve()} value="Order" />;
}

function request() {
    return (
        <Strip name="request" sections={SECTIONS}>
            <TabsPanel value="body">
                <Titled label="Name" />
            </TabsPanel>
            <TabsPanel value="headers">
                <p>Headers</p>
            </TabsPanel>
        </Strip>
    );
}

/** What a view let go of is forgotten a turn later: the reader is never back within the same one. */
async function meanwhile(): Promise<void> {
    await act(() => Promise.resolve());
}

function write(label: string, value: string): void {
    fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });
}

afterEach(cleanup);

describe('the sections of a panel inside a tab', () => {
    it('draws the open one and nothing else, however many were opened', () => {
        const tab = tabOfTest();

        render(<tab.Tab>{request()}</tab.Tab>);
        open('request', 'headers');

        expect(screen.queryByRole('textbox')).toBeNull();

        open('request', 'body');

        expect(screen.queryByText('Headers')).toBeNull();
    });

    it('finds what was written in a section on coming back to it', async () => {
        const tab = tabOfTest();

        render(<tab.Tab>{request()}</tab.Tab>);
        write('Name', 'Order pai');
        open('request', 'headers');
        await meanwhile();
        open('request', 'body');

        expect(screen.getByRole('textbox')).toHaveValue('Order pai');
    });

    it('keeps what a closed section held while another tab covers this one', async () => {
        const tab = tabOfTest();
        const first = render(<tab.Tab>{request()}</tab.Tab>);

        write('Name', 'Order pai');
        open('request', 'headers');
        await meanwhile();
        tab.away(first.unmount);
        await meanwhile();
        render(<tab.Tab>{request()}</tab.Tab>);
        open('request', 'body');

        expect(screen.getByRole('textbox')).toHaveValue('Order pai');
    });

    it('tells apart two strips that name a section alike, and a strip inside a section', () => {
        const tab = tabOfTest();

        render(
            <tab.Tab>
                <Strip name="request" sections={SECTIONS}>
                    <TabsPanel value="body">
                        <Disclosure label="Advanced">
                            <p>Sent</p>
                        </Disclosure>
                        <Strip name="scripts" sections={SECTIONS}>
                            <TabsPanel value="body">
                                <Disclosure label="Advanced">
                                    <p>Run</p>
                                </Disclosure>
                            </TabsPanel>
                        </Strip>
                    </TabsPanel>
                </Strip>
                <Strip name="response" sections={SECTIONS}>
                    <TabsPanel value="body">
                        <Disclosure label="Advanced">
                            <p>Received</p>
                        </Disclosure>
                    </TabsPanel>
                </Strip>
            </tab.Tab>,
        );
        // Only the first disclosure is opened: the others must stay as they were.
        screen
            .getAllByRole('button', { name: 'Advanced' })
            .slice(0, 1)
            .forEach((advanced) => {
                fireEvent.click(advanced);
            });

        expect(screen.getByText('Sent')).toBeVisible();
        expect(screen.queryByText('Run')).toBeNull();
        expect(screen.queryByText('Received')).toBeNull();
    });
});

describe('the editor of a section inside a tab', () => {
    function scripted() {
        return (
            <Strip name="request" sections={SECTIONS}>
                <TabsPanel value="body">
                    <CodeEditor
                        labels={{ editor: 'Script' }}
                        language="script"
                        modelKey="script-of-a-section"
                        value="const a = 1;"
                    />
                </TabsPanel>
                <TabsPanel value="headers">
                    <p>Headers</p>
                </TabsPanel>
            </Strip>
        );
    }

    async function mounted(): Promise<editor.ITextModel> {
        await waitFor(() => {
            expect(editor.getEditors()).toHaveLength(1);
        });

        const [model] = editor.getModels();

        if (model === undefined) {
            throw new Error('The section made no document.');
        }

        return model;
    }

    it('lets its document go as the section is left', async () => {
        const tab = tabOfTest();

        render(<tab.Tab>{scripted()}</tab.Tab>);
        await mounted();
        open('request', 'headers');

        expect(editor.getEditors()).toEqual([]);
        expect(editor.getModels()).toEqual([]);
    });

    /** The history is the document's: it stays, with no editor on it until the section is back. */
    it('keeps a written document for its history, held by no editor', async () => {
        const tab = tabOfTest();
        const view = render(<tab.Tab>{scripted()}</tab.Tab>);
        const model = await mounted();

        act(() => {
            model.pushEditOperations(
                [],
                [{ range: model.getFullModelRange(), text: 'const b = 2;' }],
                () => null,
            );
        });
        open('request', 'headers');

        expect(model.isDisposed()).toBe(false);
        expect(model.isAttachedToEditor()).toBe(false);

        open('request', 'body');
        await mounted();

        expect(editor.getEditors()[0]?.getModel()).toBe(model);
        expect(model.canUndo()).toBe(true);

        view.unmount();
        tab.close();

        expect(editor.getModels()).toEqual([]);
    });
});
