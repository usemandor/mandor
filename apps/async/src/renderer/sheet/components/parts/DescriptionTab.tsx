import { useMessages } from '@mandor/i18n';
import { TabsTab } from '@mandor/ui';

type DescriptionTabProps = {
    shown: boolean;
};

/** The part with what the description says beyond its first paragraph, when it says more. */
export function DescriptionTab({ shown }: DescriptionTabProps) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    return <TabsTab label={sheet('description')} value="description" />;
}
