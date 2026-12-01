import fs from 'node:fs';

export default async function parseOptionsFile (filepath) {
    if (!fs.existsSync(filepath)) {
        throw new Error('"' + filepath + '" is not found.');
    }
    if (!/\.json$/.test(filepath)) {
        throw new Error('"' + filepath + '" is invalid file format.');
    }

    const src = await fs.promises.readFile(filepath, 'utf8');
    try {
        return JSON.parse(src);
    } catch (e) {
        throw new Error('fail to parse JSON file.');
    }
}
