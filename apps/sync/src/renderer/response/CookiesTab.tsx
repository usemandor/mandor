import { useMessages } from '@mandor/i18n';
import type { HttpResponse } from '@mandor/schema';
import { TabsTab } from '@mandor/ui';

import { carriesCookies } from './lib/carries-cookies.js';

type CookiesTabProps = { response: HttpResponse };

/** The tab of the cookies, over an answer of a protocol that has them. */
export function CookiesTab({ response }: CookiesTabProps) {
    const labels = useMessages('requests');

    if (!carriesCookies(response)) {
        return null;
    }

    return (
        <TabsTab filled={response.cookies.length > 0} label={labels('cookies')} value="cookies" />
    );
}
