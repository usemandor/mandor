/* global createImageBitmap, OffscreenCanvas */
import { CHANNEL_MARGIN, differingPixels, PIXEL_MARGIN } from './pixels.mjs';

/** What a WebP keeps: at this quality it looks the same as without loss and weighs a fifth. */
const QUALITY = 0.9;

/**
 * The window itself decodes and encodes the pictures: it already reads PNG and WebP, and writes
 * a WebP, so nothing has to be installed for it. What is compared is the new picture as it would
 * be written, since the one on disk already went through the same.
 */
async function inPage({ fresh, kept, type, margin, quality }, differing) {
    function bytesOf(text) {
        return Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    }

    async function drawn(text) {
        const bitmap = await createImageBitmap(new Blob([bytesOf(text)]));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext('2d', { willReadFrequently: true });

        context.drawImage(bitmap, 0, 0);

        return { canvas, data: context.getImageData(0, 0, bitmap.width, bitmap.height).data };
    }

    async function textOf(blob) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let text = '';

        for (let at = 0; at < bytes.length; at += 32_768) {
            text += String.fromCharCode(...bytes.subarray(at, at + 32_768));
        }

        return btoa(text);
    }

    async function written(text) {
        const { canvas } = await drawn(text);

        return textOf(await canvas.convertToBlob({ quality, type: 'image/webp' }));
    }

    const encoded = type === 'webp' ? await written(fresh) : fresh;

    if (kept === null) {
        return { pixels: null, encoded };
    }

    const next = await drawn(encoded);
    const before = await drawn(kept);
    const sized =
        before.canvas.width === next.canvas.width && before.canvas.height === next.canvas.height;

    return { pixels: sized ? differing(before.data, next.data, margin) : null, encoded };
}

/**
 * What a new picture is against the one on disk: the bytes to write, when it shows something
 * else, or nothing to do. `pixels` is null for a picture that is new or changed its size.
 */
export async function judge(page, { shot, kept, type }) {
    const asked = {
        fresh: shot.toString('base64'),
        kept: kept === null ? null : kept.toString('base64'),
        margin: CHANNEL_MARGIN,
        quality: QUALITY,
        type,
    };
    const result = await page.evaluate(
        `(${String(inPage)})(${JSON.stringify(asked)}, ${String(differingPixels)})`,
    );
    const changed = result.pixels === null || result.pixels > PIXEL_MARGIN;

    return { changed, pixels: result.pixels, bytes: Buffer.from(result.encoded, 'base64') };
}
