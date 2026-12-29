import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const cli = path.resolve(import.meta.dirname, '../bin/ejs-cli');

test('--skip-unchanged preserves timestamps only for identical output', (t) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ejs-cli-'));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
    const dest = path.join(cwd, 'out', 'index.html');
    fs.writeFileSync(path.join(cwd, 'index.ejs'), 'Hello <%= name %>');

    function render(name, ...flags) {
        execFileSync(process.execPath, [
            cli, 'index.ejs', '--out', 'out', '--options', JSON.stringify({ name }), ...flags
        ], { cwd });
    }

    render('Ada', '--skip-unchanged');
    assert.equal(fs.readFileSync(dest, 'utf8'), 'Hello Ada');

    // Set a known past timestamp so the test needs no time delay.
    const past = new Date('2000-01-01T00:00:00Z');
    fs.utimesSync(dest, past, past);
    render('Ada', '--skip-unchanged');
    assert.equal(fs.statSync(dest).mtimeMs, past.getTime());

    render('Eve', '--skip-unchanged');
    assert.equal(fs.readFileSync(dest, 'utf8'), 'Hello Eve');

    fs.utimesSync(dest, past, past);
    render('Eve');
    assert.notEqual(fs.statSync(dest).mtimeMs, past.getTime());
});
