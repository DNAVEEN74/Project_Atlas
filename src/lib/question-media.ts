import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const reviewMediaRoot = path.join(process.cwd(), 'Jsons', 'review-assets', 'pyq');
const routePrefix = '/api/question-media/';
const imageName = /^([a-f0-9]{2})\/([a-f0-9]{64})\.(png|jpeg|webp)$/;

export function mediaLocation(value: string) {
    const relative = value.replace(/^\/(?:api\/question-media|pyq)\//, '');
    const match = imageName.exec(relative);
    if (!match || !match[2].startsWith(match[1]) || relative === value) return null;
    return {
        url: routePrefix + relative,
        pathname: path.join(reviewMediaRoot, relative),
        contentType: 'image/' + match[3],
    };
}

export async function storeQuestionMedia(file: File) {
    const buffer = Buffer.from(await file.arrayBuffer());
    const digest = createHash('sha256').update(buffer).digest('hex');
    const location = mediaLocation(`${routePrefix}${digest.slice(0, 2)}/${digest}.${file.type.slice(6)}`)!;
    await mkdir(path.dirname(location.pathname), { recursive: true });
    try {
        await writeFile(location.pathname, buffer, { flag: 'wx' });
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    return location.url;
}
