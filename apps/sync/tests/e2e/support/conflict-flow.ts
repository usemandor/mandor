// The tab of a clash driven the way a user drives it, and the pieces of the road around it.

import { expect, type Locator, type Page } from '@playwright/test';

import { saveRequest } from './send-flow.js';
import { writeBody, writeHeaderValue } from './spanish-flow.js';
import { openSection } from '../../../../../packages/ui/tests/support/open-section.js';

/** The few words the bottom bar says of how the window stands. */
export function statusOf(page: Page): Locator {
    return page.locator('[data-part="status-line"] [data-part="status-text"]');
}

/** The header and the body of the request in front, both written over what they had. */
export async function editHeaderAndBody(page: Page, value: string, body: string): Promise<void> {
    await writeHeaderValue(page, value);
    await openSection(page, 'Body');
    await writeBody(page, body);
    await saveRequest(page);
}

/** The page of everything that clashed, which is one tab however it is opened. */
function conflictsTab(page: Page): Locator {
    return page.getByRole('tab', { name: /^Conflictos/ });
}

/** Presses the answer of the notice that said something clashed: the page opens on the file. */
export async function pressResolveInNotice(page: Page): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Resolver' }).first().click();
    await expect(conflictsTab(page)).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Crear pedido');
}

/** Picks a side in a part, whoever the other side says it is, or both of them. */
export async function pickSide(
    page: Page,
    side: 'mine' | 'theirs' | 'both',
    part: string,
): Promise<void> {
    const names = { mine: 'lo mío', theirs: '(?:lo entrante|lo de .+)', both: 'los dos' };

    await page
        .getByRole('button', { name: new RegExp(`^Usar ${names[side]} en ${part}$`) })
        .click();
}

/** What the page says the file will be once written. */
export async function readResult(page: Page): Promise<string> {
    await page.getByRole('button', { exact: true, name: 'Resultado' }).click();

    const lines = page.locator('[data-part="conflict-lines-scroller"]');

    await expect(lines).toContainText('X-Canal');

    return lines.innerText();
}

/** Writes the answers down from the head of the file, which stays on the page as answered. */
export async function pressResolve(page: Page): Promise<void> {
    const head = page.locator('[data-part="conflict-header"]');

    await expect(head.getByRole('button', { exact: true, name: 'Resolver' })).toBeEnabled();
    await head.getByRole('button', { exact: true, name: 'Resolver' }).click();
    await expect(head).toContainText('Resuelto');
    await expect(conflictsTab(page)).toHaveCount(1);
}
