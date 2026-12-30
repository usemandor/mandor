// A process loads the language it reads and lets go of it when another is picked, so whoever
// makes a translator loads its language first. A test makes one in any language and at once:
// every language is in before each test, the one a test before let go included.
//
// Reached by path and not through the barrel of the package: what a setup loads runs for every
// file, and the barrel would load React in the node ones.
import { beforeEach } from 'vitest';

import { LANGUAGE_CODES } from '../../packages/i18n/src/generated/resources.js';
import { loadMessages } from '../../packages/i18n/src/held-messages.js';

async function holdEveryLanguage(): Promise<void> {
    await Promise.all(LANGUAGE_CODES.map((language) => loadMessages(language)));
}

await holdEveryLanguage();
beforeEach(holdEveryLanguage);
