import { editor } from 'monaco-editor/editor/editor.api.js';

import type { EditorLentLabels } from '../editor-lent.js';
import type { EditorReference } from '../editor-reference.js';
import type { LentRow } from '../lent-rows.js';

/** What a painted row asks of the editor it is painted in. */
export type RowSetting = {
    /** The width of one column, in pixels. */
    column: number;
    lineHeight: number;
    labels: EditorLentLabels;
    onMore: (key: string) => void;
    onOpen: (name: string, aside: boolean) => void;
};

type CodeRow = Extract<LentRow, { kind: 'code' }>;

/** The colours of the theme in use, a line at a time, with the spaces written as spaces. */
function colorized(texts: readonly string[]): DocumentFragment[] {
    const model = editor.createModel(texts.join('\n'), 'jsonc');
    const lines = texts.map((_, at) => {
        const holder = document.createElement('template');

        holder.innerHTML = editor.colorizeModelLine(model, at + 1);
        const walker = document.createTreeWalker(holder.content, NodeFilter.SHOW_TEXT);

        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
            node.textContent = node.textContent?.replaceAll('\u00a0', ' ') ?? '';
        }

        return holder.content;
    });

    model.dispose();

    return lines;
}

/** The place, in the text nodes of a line, of an offset of its text. */
function pointAt(line: Node, offset: number): { node: Node; at: number } {
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let left = offset;
    let node = walker.nextNode();

    while (node !== null && left > (node.textContent?.length ?? 0)) {
        left -= node.textContent?.length ?? 0;
        node = walker.nextNode();
    }

    return node === null ? { node: line, at: line.childNodes.length } : { node, at: left };
}

/** What is said of a name, drawn after it. */
function insertNote(line: Node, offset: number, said: string): void {
    const after = document.createRange();
    const close = pointAt(line, offset);
    const note = document.createElement('span');

    note.className = 'mandor-reference-note';
    note.dataset['note'] = said;
    after.setStart(close.node, close.at);
    after.collapse(true);
    after.insertNode(note);
}

/** The name underlined and pressable as it is in the written text, and what is said of it. */
function markLink(line: Node, link: EditorReference, setting: RowSetting): void {
    if (link.note !== undefined) {
        insertNote(line, link.to, link.note);
    }

    const name = document.createRange();
    const start = pointAt(line, link.from + 1);
    const end = pointAt(line, link.to - 1);
    const anchor = document.createElement('span');

    name.setStart(start.node, start.at);
    name.setEnd(end.node, end.at);
    anchor.classList.toggle('mandor-reference', link.missing !== true);
    anchor.classList.toggle('mandor-reference-broken', link.error !== undefined);

    if (link.error !== undefined) {
        anchor.title = link.error;
    }

    anchor.append(name.extractContents());
    anchor.addEventListener('click', (event) => {
        const selected = document.getSelection()?.isCollapsed === false;

        if (link.missing !== true && !selected) {
            setting.onOpen(link.name, event.altKey);
        }
    });
    name.insertNode(anchor);
}

function guideAt(column: number, setting: RowSetting): HTMLElement {
    const guide = document.createElement('span');

    guide.className = 'mandor-lent-guide';
    guide.style.left = `${String(Math.max(0, column * setting.column - 7))}px`;
    guide.setAttribute('aria-hidden', 'true');

    return guide;
}

function moreButton(row: Extract<LentRow, { kind: 'more' }>, setting: RowSetting): HTMLElement {
    const button = document.createElement('button');

    button.type = 'button';
    // Painted text is kept from screen readers: the keys that unfold reach the rest.
    button.tabIndex = -1;
    button.className = 'mandor-lent-more';
    button.textContent = setting.labels.more(row.count);
    button.addEventListener('click', () => {
        setting.onMore(row.key);
    });

    return button;
}

function code(row: CodeRow, line: DocumentFragment, setting: RowSetting): HTMLElement {
    const text = document.createElement('span');

    row.links.forEach((link) => {
        markLink(line, link, setting);
    });
    text.className = row.lent ? 'mandor-lent-code mandor-lent-toned' : 'mandor-lent-code';
    text.append(line);

    return text;
}

function rowNode(
    row: LentRow,
    line: DocumentFragment | undefined,
    setting: RowSetting,
): HTMLElement {
    const node = document.createElement('div');

    node.className = 'mandor-lent-row';
    node.style.paddingLeft = `${String(row.indent * setting.column)}px`;
    node.style.minHeight = `${String(setting.lineHeight)}px`;
    node.append(...row.guides.map((column) => guideAt(column, setting)));

    if ('text' in row && line !== undefined) {
        node.append(code(row, line, setting));
    }

    if ('count' in row) {
        node.append(moreButton(row, setting));
    }

    return node;
}

/** The rows as they are painted, one element each, in order. */
export function paintRows(rows: readonly LentRow[], setting: RowSetting): HTMLElement[] {
    const lines = colorized(rows.map((row) => ('text' in row ? row.text : '')));

    return rows.map((row, at) => rowNode(row, lines[at], setting));
}
