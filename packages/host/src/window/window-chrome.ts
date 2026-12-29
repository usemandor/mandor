import type { BrowserWindowConstructorOptions } from 'electron';

type WindowChromeOptions = Pick<
    BrowserWindowConstructorOptions,
    'titleBarOverlay' | 'titleBarStyle' | 'trafficLightPosition'
>;

/** The height of the title row and of the traffic lights macOS draws in it, at the size of the app. */
const TITLE_ROW = 40;
const TRAFFIC_LIGHTS = 18;

/** Where the traffic lights sit so they stay centred on a title row drawn `factor` times larger. */
export function trafficLightPositionAt(factor: number): { x: number; y: number } {
    return { x: 12, y: Math.max(2, Math.round((TITLE_ROW * factor - TRAFFIC_LIGHTS) / 2)) };
}

/**
 * Every platform hides the system title bar and keeps the row the renderer paints. macOS keeps
 * the system traffic lights and only asks them centered on the height of that row; the overlay
 * it asks for paints nothing, it only tells the stylesheet how far the lights reach, at any
 * zoom. The other desktop systems get their controls from the renderer too, so no overlay is
 * requested and the system paints nothing inside the row.
 */
export function windowChromeOptions(
    platform: NodeJS.Platform = process.platform,
): WindowChromeOptions {
    if (platform === 'darwin') {
        return {
            titleBarOverlay: true,
            titleBarStyle: 'hidden',
            trafficLightPosition: trafficLightPositionAt(1),
        };
    }

    return { titleBarStyle: 'hidden' };
}
