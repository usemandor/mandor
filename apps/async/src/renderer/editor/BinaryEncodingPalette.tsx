import { useMessages } from '@mandor/i18n';
import type { IconName } from '@mandor/icons';
import { BINARY_ENCODINGS, type BinaryEncoding, type MessagePayloadType } from '@mandor/schema';
import { EditorRailPalette } from '@mandor/ui';

const CHOICES = {
    base64: { icon: 'code', name: 'binaryEncodingBase64' },
    hex: { icon: 'hex', name: 'binaryEncodingHex' },
    text: { icon: 'text', name: 'binaryEncodingText' },
} as const satisfies Record<BinaryEncoding, { icon: IconName; name: string }>;

type BinaryEncodingPaletteProps = {
    /** Nothing said is plain text. */
    encoding: BinaryEncoding | undefined;
    onValueChange: (encoding: BinaryEncoding) => void;
    payloadType: MessagePayloadType;
};

/** How the bytes of a binary payload are written, beside the type; other types have none. */
export function BinaryEncodingPalette({
    encoding = 'text',
    onValueChange,
    payloadType,
}: BinaryEncodingPaletteProps) {
    const messages = useMessages('messages');

    if (payloadType !== 'binary') {
        return null;
    }

    return (
        <EditorRailPalette
            detail={messages(CHOICES[encoding].name)}
            groups={[
                {
                    label: messages('binaryEncodingLabel'),
                    options: BINARY_ENCODINGS.map((value) => ({
                        icon: CHOICES[value].icon,
                        label: messages(CHOICES[value].name),
                        value,
                    })),
                },
            ]}
            icon={CHOICES[encoding].icon}
            label={messages('binaryEncodingLabel')}
            onValueChange={(value) => {
                const next = BINARY_ENCODINGS.find((entry) => entry === value);

                if (next !== undefined) {
                    onValueChange(next);
                }
            }}
            value={encoding}
        />
    );
}
