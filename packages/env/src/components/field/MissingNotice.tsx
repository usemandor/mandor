import { Button } from '@mandor/ui';

type MissingNoticeProps = {
    action: string;
    onAction: () => void;
    text: string;
};

/** What a popover says of a name nothing answers, and the one way to give it an answer. */
export function MissingNotice({ action, onAction, text }: MissingNoticeProps) {
    return (
        <>
            <p className="text-sm text-text-secondary">{text}</p>
            <Button onClick={onAction} variant="secondary">
                {action}
            </Button>
        </>
    );
}
