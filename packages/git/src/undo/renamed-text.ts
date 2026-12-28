import { parseYaml } from '@mandor/merge';
import { docTextWith } from '@mandor/store-fs';

/**
 * A text of a thing of the repo carrying another name, everything else as it was; null for one
 * too broken to be written again.
 */
export function renamedText(path: string, text: string, name: string): string | null {
    if (path.endsWith('.md')) {
        return docTextWith(text, { title: name });
    }

    const document = parseYaml(text);

    if (document.errors.length > 0) {
        return null;
    }

    document.set('name', name);

    return document.toString({ lineWidth: 0 });
}
