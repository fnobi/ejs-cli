import fs from 'node:fs';
import path from 'node:path';

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import ejs from 'ejs';
import { glob } from 'glob';
import chalk from 'chalk';

import fetchStdio from './fetchStdio.mjs';
import parseOptionsFile from './parseOptionsFile.mjs';

const parser = yargs(hideBin(process.argv))
    .version(false)
    .help(false)
    .option('h', {
        type: 'boolean',
        alias: 'help',
        default: false,
        description: 'show this help.',
    })
    .option('f', {
        type: 'string',
        alias: 'file',
        description: 'give ejs template file path.',
    })
    .option('b', {
        type: 'string',
        alias: 'base-dir',
        default: './',
        description: 'base directory that -f is relative to.',
    })
    .option('e', {
        type: 'string',
        description: 'exclude files and/or directories',
        alias: 'exclude'
    })
    .option('o', {
        type: 'string',
        description: 'file to write compiled.',
        alias: 'out'
    })
    .option('skip-unchanged', {
        type: 'boolean',
        default: false,
        description: 'skip writing identical output files.',
    })
    .option('O', {
        type: 'string',
        description: 'option variables (file path or JSON string).',
        alias: 'options'
    });

const argv = parser.parseSync();

const excludes = argv.e ? (typeof argv.e === 'string' ? argv.e.split(' ') : argv.e) : null;
const srcGlob = argv.file || (argv._.length ? String(argv._[0]) : undefined);
const outDir = argv.out;
const baseDir = argv.b;

const verbose = !!outDir; // output log only file output mode.
function log (tag, msg) {
    if (!verbose) {
        return;
    }
    console.log(chalk.green(tag + ':\t' + msg));
}

async function writeCompiled (result, srcPath) {
    if (!outDir) {
        log('output', 'STDOUT');
        console.log(result);
        return;
    }

    let relPath = path.relative(baseDir, srcPath).replace(/\.ejs$/, '');
    if (!/\./.test(path.basename(relPath))) {
        relPath += '.html';
    }

    const dest = path.join(outDir, relPath);
    if (argv.skipUnchanged) {
        try {
            const current = await fs.promises.readFile(dest);
            if (current.equals(Buffer.from(result, 'utf8'))) {
                log('skip', '"' + dest + '"');
                return;
            }
        } catch (err) {
            if (err.code !== 'ENOENT') {
                throw err;
            }
        }
    }

    log('output', '"' + dest + '"');
    await fs.promises.mkdir(path.dirname(dest), { recursive: true });
    await fs.promises.writeFile(dest, result, { encoding: 'utf8' });
}

async function loadOptions () {
    if (!argv.options) {
        log('opts', 'none');
        return {};
    }

    if (fs.existsSync(argv.options)) {
        log('opts', '"' + argv.options + '"');
        return parseOptionsFile(argv.options);
    }

    log('options', argv.options);
    try {
        return JSON.parse(argv.options);
    } catch (e) {
        throw new Error('fail to parse options JSON.\n => ' + argv.options);
    }
}

async function main () {
    if (argv.help) {
        parser.showHelp();
        return;
    }

    const options = await loadOptions();

    if (!srcGlob) {
        const src = await fetchStdio();
        await writeCompiled(ejs.render(src, options), null);
        return;
    }

    let srcPaths = (await glob(path.join(baseDir, srcGlob))).sort();
    if (excludes) {
        srcPaths = srcPaths.filter((p) => !excludes.some((toExclude) => p.includes(toExclude)));
    }

    let failed = false;
    await Promise.all(srcPaths.map(async (srcPath) => {
        try {
            const result = await ejs.renderFile(srcPath, options);
            await writeCompiled(result, srcPath);
        } catch (err) {
            failed = true;
            console.error(err);
        }
    }));
    if (failed) {
        process.exitCode = 1;
    }
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
