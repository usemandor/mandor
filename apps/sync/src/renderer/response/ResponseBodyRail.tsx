import { useMessages } from '@mandor/i18n';
import { EditorRail, EditorRailButton, EditorRailRule } from '@mandor/ui';

import { BodyFormatPalette } from './BodyFormatPalette.js';
import type { BodyFormat } from './lib/body-formats.js';

/** What the rail can ask for. What has nothing to copy has no `copy`, nor `save` what is no file. */
export type ResponseBodyActions = {
    copy: (() => void) | null;
    save: (() => void) | null;
    setFormat: (format: BodyFormat) => void;
    setPreview: (preview: boolean) => void;
    setWrap: (wrap: boolean) => void;
};

/**
 * How the body is shown: in which format, drawn or not (`null` when it cannot be drawn), and
 * whether long lines wrap (`null` when what is shown has no lines).
 */
type ResponseBodyShow = {
    format: BodyFormat;
    preview: boolean | null;
    wrap: boolean | null;
};

type ResponseBodyRailProps = {
    actions: ResponseBodyActions;
    show: ResponseBodyShow;
};

/**
 * The rail beside a body: the format it is read in and the switch that draws it as a browser
 * would, the one that wraps its lines, then, after a line, what to do with what is on screen. Copy
 * and save are about what is on screen and in the file, and neither opens a dialog of its own.
 */
export function ResponseBodyRail({ actions, show }: ResponseBodyRailProps) {
    const words = useMessages('editor');

    return (
        <EditorRail label={words('rail')}>
            <BodyFormatPalette onChange={actions.setFormat} value={show.format} />
            <PreviewToggle onPreview={actions.setPreview} preview={show.preview} />
            <WrapToggle onWrap={actions.setWrap} wrap={show.wrap} />
            <EditorRailRule />
            <CopyButton copy={actions.copy} />
            <SaveButton save={actions.save} />
        </EditorRail>
    );
}

type PreviewToggleProps = {
    onPreview: ResponseBodyActions['setPreview'];
    preview: ResponseBodyShow['preview'];
};

function PreviewToggle({ onPreview, preview }: PreviewToggleProps) {
    const labels = useMessages('requests');

    if (preview === null) {
        return null;
    }

    return (
        <EditorRailButton
            active={preview}
            icon="preview"
            label={labels('viewPreview')}
            onClick={() => {
                onPreview(!preview);
            }}
        />
    );
}

type WrapToggleProps = {
    onWrap: ResponseBodyActions['setWrap'];
    wrap: ResponseBodyShow['wrap'];
};

function WrapToggle({ onWrap, wrap }: WrapToggleProps) {
    const labels = useMessages('requests');

    if (wrap === null) {
        return null;
    }

    return (
        <EditorRailButton
            active={wrap}
            icon="wrap-text"
            label={labels('wrapLines')}
            onClick={() => {
                onWrap(!wrap);
            }}
        />
    );
}

function CopyButton({ copy }: { copy: ResponseBodyActions['copy'] }) {
    const labels = useMessages('requests');

    if (copy === null) {
        return null;
    }

    return <EditorRailButton icon="copy" label={labels('copy')} onClick={copy} />;
}

function SaveButton({ save }: { save: ResponseBodyActions['save'] }) {
    const labels = useMessages('requests');

    if (save === null) {
        return null;
    }

    return <EditorRailButton icon="export" label={labels('saveBody')} onClick={save} />;
}
