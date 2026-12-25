import { AddIcon, CloudIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { Button, PageActions, PageDescription, PageHeader, PageIcon, PageTitle } from '@mandor/ui';

type OriginHeaderProps = { onAdd: () => void };

/** The head of the origins page: what it is, what an origin means and how one is added. */
export function OriginHeader({ onAdd }: OriginHeaderProps) {
    const messages = useMessages('origins');

    return (
        <PageHeader>
            <PageIcon>
                <CloudIcon size="xl" />
            </PageIcon>
            <PageTitle id="origins-heading">{messages('heading')}</PageTitle>
            <PageDescription>{messages('subtitle')}</PageDescription>
            <PageActions>
                <Button onClick={onAdd} variant="primary">
                    <AddIcon size="sm" />
                    {messages('addAction')}
                </Button>
            </PageActions>
        </PageHeader>
    );
}
