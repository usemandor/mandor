import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

/** The doors of the window the scenes share, each named as the catalogue of texts names it. */

/** Opens a collection or a folder of the sidebar, by its name in the workspace. */
export async function unfold(page, name) {
    const item = page.getByRole('treeitem', { exact: true, name });

    await item.waitFor();

    if ((await item.getAttribute('aria-expanded')) === 'false') {
        await item.click();
    }
}

/** Opens a request or a message of a collection in a tab of its own. */
export async function openItem(page, name, collection = 'Orders') {
    await unfold(page, collection);
    await page.getByRole('treeitem', { name: new RegExp(`${name}$`, 'u') }).dblclick();
}

/** Chooses the environment of the window, from the switch of the title bar. */
export async function chooseEnvironment(page, name) {
    await page.locator('[data-part="title-environment"]').getByRole('button').click();
    await page.getByRole('menuitem', { exact: true, name }).click();
}

/** Sends the request of the open tab and waits for its response. */
export async function send(page, say) {
    await page.getByRole('button', { exact: true, name: say('requests:send') }).click();
    await page.locator('[data-part="response-status"]').waitFor();
}

/** Opens a section of the sidebar that starts closed, by its title. */
export async function openSection(page, title) {
    const header = page.getByRole('button', { exact: true, name: title });

    if ((await header.getAttribute('aria-expanded')) === 'false') {
        await header.click();
    }
}

/**
 * A tab of the editor or of the response, by its title. A narrow strip folds the last ones into
 * a menu named like the list, because it is the rest of it.
 */
export async function openTab(page, title) {
    const name = new RegExp(`^${title}(\\s|$|\\d)`, 'u');
    const tab = page.locator('[data-part="tabs-list"]').getByRole('tab', { name }).first();

    await tab.waitFor({ state: 'attached' });

    if ((await tab.getAttribute('data-out-of-view')) === null) {
        await tab.click();

        return;
    }

    const strip = tab.locator('xpath=ancestor::*[@data-part="tabs-strip"]');
    const label = await strip.getByRole('tablist').getAttribute('aria-label');

    await strip.getByRole('button', { exact: true, name: label ?? '' }).click();
    await page.getByRole('menu').waitFor();
    const item = page.getByRole('menuitem', { name });

    // A strip still settling after a split counts a tab out that then fits: the menu, opened on
    // the settled strip, no longer lists it, and the tab itself is there to click.
    if ((await item.count()) === 0) {
        await page.keyboard.press('Escape');
        await tab.click();

        return;
    }

    await item.click();
}

/** The rectangle of an element grown by `pad`, for a picture that cuts around it. */
export async function around(locator, pad = 0) {
    const box = await locator.boundingBox();

    return {
        x: Math.max(0, Math.floor(box.x - pad)),
        y: Math.max(0, Math.floor(box.y - pad)),
        width: Math.ceil(box.width + pad * 2),
        height: Math.ceil(box.height + pad * 2),
    };
}

/** Opens a connection of Realtime in its tab. */
export async function openConnection(page, name) {
    await page.getByRole('option', { name: new RegExp(name, 'u') }).click();
}

/** Connects the open tab and waits for what the server says on its own. */
export async function connect(page, say, frames = 1) {
    await page.getByRole('button', { exact: true, name: say('connections:connect') }).click();
    await arrived(page, frames);
}

/** Sends the open message of a connection and waits for the answer. */
export async function sendMessage(page, say, frames) {
    await page.getByRole('button', { exact: true, name: say('connections:send') }).click();
    await arrived(page, frames);
}

/** Waits until the activity of the open connection shows this many received frames. */
async function arrived(page, count) {
    await page
        .locator('[data-part="activity-row"][data-direction="in"]')
        .nth(count - 1)
        .waitFor();
}

/** Picks a line of the menu of a connection of the sidebar. */
export async function connectionCommand(page, say, name, command) {
    const row = page.getByRole('option', { name: new RegExp(name, 'u') });

    await row.hover();
    await row.getByRole('button', { name: say('connections:rowOptions') }).click();
    await page.getByRole('menuitem', { exact: true, name: command }).click();
}

/** Opens the saved example of a request, which hangs under it in the tree. */
export async function openExample(page, request, example) {
    await page.getByRole('treeitem', { name: new RegExp(`${request}$`, 'u') }).press('ArrowRight');
    await page.getByRole('treeitem', { name: new RegExp(`${example}$`, 'u') }).dblclick();
}

/** Runs a command of the palette, by the name it is listed under. */
export async function openCommand(page, say, name) {
    await page.keyboard.press('Control+Shift+P');
    await page.getByRole('textbox', { name: say('shell:searchCommands') }).fill(name);
    await page.getByRole('option', { name: new RegExp(name, 'u') }).click();
}

/**
 * Types the value of a secret of the chosen environment: a secret does not travel in the file a
 * workspace is imported from, so a scene that shows one writes it, as its owner would.
 */
export async function typeSecret({ page, say, sandbox }, value) {
    await page.locator('[data-part="title-environment"]').getByRole('button').click();
    await page.getByRole('menuitem', { exact: true, name: say('environment:manage') }).click();

    const dialog = page.getByRole('dialog');

    await dialog.getByRole('button', { name: say('environment:keyValueReveal') }).click();
    await dialog
        .getByRole('textbox', { name: say('environment:keyValueColumnValue') })
        .nth(1)
        .click();
    await page.keyboard.type(value);
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { exact: true, name: say('environment:close') }).click();
    await dialog.waitFor({ state: 'hidden' });
    await written(join(sandbox.userDataDir, 'secrets.json'));
}

/** The value reaches the keychain behind the window, with no sign on screen: its file is the sign. */
async function written(file) {
    for (let waited = 0; !existsSync(file); waited += 50) {
        if (waited > 10_000) {
            throw new Error(`Nothing wrote ${file}`);
        }

        // timing-policy: the window says nothing when the keychain is written.
        await setTimeout(50);
    }
}

/** Opens the page a switch of the title bar manages: the origins or the workspaces. */
export async function manageFromTitle(page, current, command) {
    const bar = page.locator('[data-part="titlebar"]');

    await bar.getByRole('button', { exact: true, name: current }).first().click();
    await page.getByRole('menuitem', { exact: true, name: command }).click();
}

/** Replaces the whole text of the code editor of a panel. */
export async function writeEditor(page, text) {
    await page.locator('[data-part="code-editor"] .view-lines').first().click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(text);
}
