import { expect, type Page } from '@playwright/test';

/**
 * Switches the connection in front to Socket.IO from the first part of its address bar, where the
 * transport it speaks wears its mark. The url moves with the transport it dials — the ws:// of the
 * creation becomes the http:// of Socket.IO by itself.
 */
export async function chooseSocketIo(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'Connection type: WebSocket' }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Socket.IO' }).click();
    await expect(page.getByRole('button', { name: 'Connection type: Socket.IO' })).toBeVisible();
}
