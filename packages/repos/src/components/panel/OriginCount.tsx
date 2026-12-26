import { useMessages } from '@mandor/i18n';
import { PageCount } from '@mandor/ui';

type OriginCountProps = {
    /** How many the filters leave on screen. */
    shown: number;
    total: number;
};

/** How many origins there are, and how many of them are on screen. */
export function OriginCount({ shown, total }: OriginCountProps) {
    const messages = useMessages('origins');
    const key = shown < total ? 'countShown' : 'count';

    return <PageCount>{messages(key, { count: total, shown })}</PageCount>;
}
