import { readPins, writePins } from './pins-file.js';

/** Whether what was read holds a list of pins under `area`; anything else is left as it is. */
function holds(pins: unknown, area: string): pins is Record<string, unknown[]> {
    const list: unknown = (pins as Record<string, unknown> | null | undefined)?.[area];

    return Array.isArray(list);
}

/** A list of pins and the key in it that now goes by another. */
type Renamed = { area: string; from: string; to: string };

/** What was pinned keeps its pin when what it is called by changes. */
export async function renamePin(
    root: string,
    workspaceId: string,
    { area, from, to }: Renamed,
): Promise<void> {
    const pins = await readPins(root, workspaceId);

    if (!holds(pins, area) || !pins[area]?.includes(from)) {
        return;
    }

    const renamed = pins[area].map((key) => (key === from ? to : key));

    await writePins(root, workspaceId, { ...pins, [area]: renamed });
}
