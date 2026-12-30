import { useMessages } from '@mandor/i18n';
import { Button, Tooltip } from '@mandor/ui';

import { bridge } from '../../bridge.js';
import { fireAndForget } from '../../fire-and-forget.js';
import { useWindowZoom } from '../../hooks/useWindowZoom.js';

/**
 * The zoom of the window on the status line, only while it is not the size of the app: a window
 * that reads large or small says by how much, and pressing it goes back.
 */
export function WindowZoomButton() {
    const messages = useMessages('shell');
    const percent = useWindowZoom();
    const label = messages('zoomReset', { percent });

    if (percent === 100) {
        return null;
    }

    return (
        <Tooltip content={label}>
            <Button
                aria-label={label}
                className="text-xs text-text-secondary tabular-nums"
                data-part="window-zoom"
                onClick={() => {
                    fireAndForget(bridge.window.zoom({ step: 'reset' }));
                }}
                size="sm"
                variant="ghost"
            >
                {messages('zoomPercent', { percent })}
            </Button>
        </Tooltip>
    );
}
