import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LogLines, type LogLine } from '../../src/components/log/LogLines.js';
import { Tabs } from '../../src/components/tabs/Tabs.js';
import { TabsPanel } from '../../src/components/tabs/TabsPanel.js';
import { tabOfTest } from '../../src/testing/view-memory.js';

const LINES: readonly LogLine[] = Array.from({ length: 200 }, (_, index) => ({
    key: `line-${String(index)}`,
    text: `line ${String(index)}`,
    tone: 'log',
}));

/** Two sections and a button to each: the strip itself is not what is tested. */
function Sections({ children }: PropsWithChildren) {
    const [open, setOpen] = useState('body');

    return (
        <>
            {['body', 'headers'].map((section) => (
                <button
                    key={section}
                    onClick={() => {
                        setOpen(section);
                    }}
                    type="button"
                >
                    {section}
                </button>
            ))}
            <Tabs name="request" onValueChange={setOpen} value={open}>
                <TabsPanel value="body">{children}</TabsPanel>
                <TabsPanel value="headers">
                    <p>Headers</p>
                </TabsPanel>
            </Tabs>
        </>
    );
}

function Form() {
    return (
        <div data-part="form">
            <p>A form taller than its panel</p>
        </div>
    );
}

function open(section: string): void {
    fireEvent.click(screen.getByRole('button', { name: section }));
}

function scroller(): HTMLElement {
    const form = screen.getByText('A form taller than its panel').parentElement;

    if (form === null) {
        throw new Error('The form has no box.');
    }

    return form;
}

/** jsdom lays nothing out: the position is written where a browser would leave it. */
function scrollTo(box: Element, top: number): void {
    box.scrollTop = top;
    fireEvent.scroll(box);
}

function logTotal(): string {
    const viewport = document.querySelector('[data-part="log-lines-viewport"]');

    return viewport?.getAttribute('data-total-size') ?? '';
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the scroll of a section inside a tab', () => {
    it('is found again on coming back to the section', () => {
        const tab = tabOfTest();

        render(
            <tab.Tab>
                <Sections>
                    <Form />
                </Sections>
            </tab.Tab>,
        );
        scrollTo(scroller(), 240);
        open('headers');
        open('body');

        expect(scroller().scrollTop).toBe(240);
    });

    /** The box of the section scrolls in some panels: it stays while what it shows is gone. */
    it('is found again when the box of the section is the one that scrolls', () => {
        const tab = tabOfTest();

        render(
            <tab.Tab>
                <Sections>
                    <Form />
                </Sections>
            </tab.Tab>,
        );

        const panel = screen.getByRole('tabpanel');

        scrollTo(panel, 90);
        open('headers');
        panel.scrollTop = 0;
        open('body');

        expect(panel.scrollTop).toBe(90);
    });

    /** A row measured before counts the same on return, or the same pixel would be another row. */
    it('counts the measured lines of a long list as they stood', () => {
        const tab = tabOfTest();
        const measured = vi
            .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
            .mockReturnValue(new DOMRect(0, 0, 200, 60));

        render(
            <tab.Tab>
                <Sections>
                    <LogLines empty="Nothing" label="Tests" lines={LINES} />
                </Sections>
            </tab.Tab>,
        );
        act(() => undefined);

        const left = logTotal();

        open('headers');
        measured.mockRestore();
        open('body');

        expect(logTotal()).toBe(left);
    });
});
