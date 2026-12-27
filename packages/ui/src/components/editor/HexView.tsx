import { useMemo, type ReactNode } from 'react';

import {
    DEFAULT_HEX_ROW_WIDTH,
    hexDump,
    hexRowWidthOf,
    HEX_ROW_WIDTHS,
    type HexRowWidth,
} from '../../editor/hex-dump.js';
import { useRemembered } from '../../hooks/useRemembered.js';
import { IconButton } from '../button/IconButton.js';
import { Select } from '../input/Select.js';
import { CodeEditor } from './CodeEditor.js';

/** What the view says about itself and its actions. The words belong to whoever mounts it. */
type HexViewLabels = {
    bytesPerRow: string;
    copy: string;
    editor: string;
    hideText: string;
    showText: string;
};

type HexViewProps = {
    bytes: Uint8Array;
    labels: HexViewLabels;
    /** How many bytes are dumped at most; the owner says how much was left out. */
    limit: number;
    /** The document, not the view: the dump of one frame is kept under its own key. */
    modelKey: string;
    /** Puts the dump on the clipboard. Who mounts the view can tell a refusal; this cannot. */
    onCopy: (text: string) => void;
};

const WIDTH_OPTIONS = HEX_ROW_WIDTHS.map((width) => ({
    label: String(width),
    value: String(width),
}));

/**
 * A frame that never was text, read as bytes. The band over it belongs to the reader: how many
 * bytes a line carries, whether what they spell is printed beside them, and the whole dump on
 * the clipboard — the menu of the editor copies the selection, which is a line of a protocol
 * nobody reads by hand. What the band decides is the view's, not the frame's: the bytes are what
 * arrived, and nothing here writes them.
 */
export function HexView({ bytes, labels, limit, modelKey, onCopy }: HexViewProps): ReactNode {
    const [bytesPerRow, setBytesPerRow] = useRemembered<HexRowWidth>(
        `hex-width:${modelKey}`,
        DEFAULT_HEX_ROW_WIDTH,
    );
    const [text, setText] = useRemembered(`hex-text:${modelKey}`, true);
    const dump = useMemo(
        () => hexDump(bytes.subarray(0, limit), { ascii: text, bytesPerRow }),
        [bytes, bytesPerRow, limit, text],
    );

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="hex-view">
            <div
                className="flex h-section shrink-0 items-center justify-end gap-gap-control px-pad-panel"
                data-part="hex-view-band"
            >
                <Select
                    className="w-20"
                    label={labels.bytesPerRow}
                    onValueChange={(value) => {
                        setBytesPerRow(hexRowWidthOf(value));
                    }}
                    options={WIDTH_OPTIONS}
                    value={String(bytesPerRow)}
                />
                <IconButton
                    active={text}
                    icon="split-vertical"
                    label={text ? labels.hideText : labels.showText}
                    onClick={() => {
                        setText(!text);
                    }}
                />
                <IconButton
                    icon="copy"
                    label={labels.copy}
                    onClick={() => {
                        onCopy(dump);
                    }}
                />
            </div>
            <div className="min-h-0 min-w-0 flex-1" data-part="hex-view-dump">
                <CodeEditor
                    labels={{ editor: labels.editor }}
                    language="binary"
                    modelKey={modelKey}
                    options={{ lineNumbers: 'off', readOnly: true }}
                    value={dump}
                />
            </div>
        </div>
    );
}
