import { useMessages } from '@mandor/i18n';
import type { HttpResponse } from '@mandor/schema';
import { TabsTab } from '@mandor/ui';

import { answeredOverHttp } from './lib/answered-over-http.js';

type CookiesTabProps = { response: HttpResponse };

/** The tab of the cookies, over an answer of a protocol that has them. */
export function CookiesTab({ response }: CookiesTabProps) {
    const labels = useMessages('requests');

    if (!answeredOverHttp(response)) {
        return null;
    }

    return (
        <TabsTab filled={response.cookies.length > 0} label={labels('cookies')} value="cookies" />
    );
}
