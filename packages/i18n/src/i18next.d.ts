import 'i18next';

import type { DEFAULT_NAMESPACE, EN_RESOURCE } from './generated/resources.js';

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: typeof DEFAULT_NAMESPACE;
        /** `{{limit, size}}` takes the bytes of a limit and says its name. */
        interpolationFormatTypeMap: { size: number };
        resources: typeof EN_RESOURCE;
    }
}
