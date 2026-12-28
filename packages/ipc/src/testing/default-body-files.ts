import type { BodyFilesArea } from '../body-files/body-files-area.js';
import { success } from '../result/success.js';

/**
 * The files area a test gets when it says nothing about files: the dialog is closed without a
 * choice, none was chosen before and every path asked about is here.
 */
export function defaultBodyFiles(): BodyFilesArea {
    return {
        pick: () => Promise.resolve(success({ files: [] })),
        forget: () => Promise.resolve(success({})),
        check: () => Promise.resolve(success({ chosen: [], absent: [] })),
    };
}
