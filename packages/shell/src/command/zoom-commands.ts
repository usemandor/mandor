import type { WindowZoomStep } from '@mandor/ipc';
import type { IconName } from '@mandor/ui';

import { bridge } from '../bridge.js';
import { fireAndForget } from '../fire-and-forget.js';
import type { Command } from './command-registry.js';

type Zoom = { icon: IconName; id: string; step: WindowZoomStep; title: string };

const ZOOMS: readonly Zoom[] = [
    { icon: 'zoom-in', id: 'window.zoomIn', step: 'in', title: 'commands:zoomIn' },
    { icon: 'zoom-out', id: 'window.zoomOut', step: 'out', title: 'commands:zoomOut' },
    { icon: 'discard', id: 'window.zoomReset', step: 'reset', title: 'commands:zoomReset' },
];

/** The zoom of the whole window, the same main moves with its keys and its menu. */
export const ZOOM_COMMANDS: readonly Command[] = ZOOMS.map(({ icon, id, step, title }) => ({
    category: 'commands:categoryWindow',
    icon,
    id,
    run: () => {
        fireAndForget(bridge.window.zoom({ step }));
    },
    title,
}));
