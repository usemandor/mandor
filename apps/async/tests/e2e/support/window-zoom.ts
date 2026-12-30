import { expect, type ElectronApplication, type Page } from '@playwright/test';

/** The switch of the settings that lets the wheel resize text, off as the app ships. */
export async function enableWheelZoom(page: Page): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Settings' }).click();
    await page.getByRole('switch', { name: /^Zoom with (Ctrl|Cmd) \+ wheel$/u }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
}

/**
 * The zoom key with one of the keys of the zoom, sent to the window the way a keyboard sends it.
 * A key of Playwright reaches the page and skips what main hears first.
 */
export async function pressZoomKey(app: ElectronApplication, keyCode: string): Promise<void> {
    await app.evaluate(({ BrowserWindow }, code) => {
        const contents = BrowserWindow.getAllWindows()[0]?.webContents;
        const modifiers: ('control' | 'meta')[] = [
            process.platform === 'darwin' ? 'meta' : 'control',
        ];

        contents?.sendInputEvent({ keyCode: code, modifiers, type: 'keyDown' });
        contents?.sendInputEvent({ keyCode: code, modifiers, type: 'keyUp' });
    }, keyCode);
}

/** How large Chromium draws the window, rounded as the status line says it. */
export function windowPercent(app: ElectronApplication): Promise<number> {
    return app.evaluate(({ BrowserWindow }) =>
        Math.round((BrowserWindow.getAllWindows()[0]?.webContents.getZoomFactor() ?? 0) * 100),
    );
}
