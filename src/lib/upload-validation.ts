export async function validateImage(file: File) {
    if (!(file instanceof File) || file.size === 0 || file.size > 4 * 1024 * 1024) return 'Upload an image smaller than 4 MB';
    const b = Buffer.from(await file.slice(0, 12).arrayBuffer());
    const valid = file.type === 'image/png' ? b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
        : file.type === 'image/jpeg' ? b[0] === 255 && b[1] === 216 && b[2] === 255
        : file.type === 'image/webp' ? b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' : false;
    return valid ? null : 'Use a valid PNG, JPEG or WebP image';
}
