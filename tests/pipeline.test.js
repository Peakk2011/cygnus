import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { cygnusPlugin, processCygnusHtml } from '../cygnus/lib/vite-helpers.js';

const createFixture = () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cygnus-test-'));

    return {
        dir,
        write(relativePath, contents) {
            const filePath = path.join(dir, relativePath);
            mkdirSync(path.dirname(filePath), { recursive: true });
            writeFileSync(filePath, contents);
            return filePath;
        },
        cleanup() {
            rmSync(dir, { recursive: true, force: true });
        }
    };
};

test('resolves nested components identically in dev and build', (t) => {
    const fixture = createFixture();
    t.after(() => fixture.cleanup());

    const entryPath = fixture.write('src/index.html', [
        '@using "#shell" from "./shell.html"',
        '<html lang="en"><body><main id="shell">Fallback</main></body></html>'
    ].join('\n'));
    fixture.write('src/shell.html', [
        '@using "#title" from "./title.html"',
        '<section><script>const markup = \'<h1 id="title">not the target</h1>\';</script>',
        '<h1 id="title">Fallback title</h1></section>'
    ].join('\n'));
    fixture.write('src/title.html', "*title = 'Resolved title';\n<span>*title</span>");

    const input = [
        '@using "#shell" from "./shell.html"',
        '<html lang="en"><body><main id="shell">Fallback</main></body></html>'
    ].join('\n');
    const common = {
        fileDir: path.dirname(entryPath),
        filePath: entryPath,
        rootDir: path.dirname(entryPath)
    };

    const dev = processCygnusHtml(input, { ...common, isBuild: false });
    const build = processCygnusHtml(input, { ...common, isBuild: true });

    assert.match(dev, /<script>const markup = '<h1 id="title">not the target<\/h1>';<\/script>\s*<h1 id="title"><span>Resolved title<\/span><\/h1>/);
    assert.equal(dev, build);
    assert.doesNotMatch(dev, /fetch\(|await using\(/);
});

test('detects component cycles', (t) => {
    const fixture = createFixture();
    t.after(() => fixture.cleanup());

    const entryPath = fixture.write('src/index.html', '');
    fixture.write('src/a.html', '@using "#b" from "./b.html"\n<div id="b"></div>');
    fixture.write('src/b.html', '@using "#a" from "./a.html"\n<div id="a"></div>');

    const output = processCygnusHtml(
        '@using "#a" from "./a.html"\n<html><body><main id="a"></main></body></html>',
        {
            fileDir: path.dirname(entryPath),
            filePath: entryPath,
            rootDir: path.dirname(entryPath)
        }
    );

    assert.match(output, /"cygnus: component cycle detected/);
});

test('uses the configured Vite root without appending src twice', (t) => {
    const fixture = createFixture();
    t.after(() => fixture.cleanup());

    const root = path.join(fixture.dir, 'src');
    mkdirSync(root, { recursive: true });
    const entryPath = fixture.write('src/index.html', [
        '@using "#card" from "./card.html"',
        '<html><body><main id="card"></main></body></html>'
    ].join('\n'));
    fixture.write('src/card.html', '<article>Root-relative component</article>');

    const plugin = cygnusPlugin({ silent: true });
    plugin.configResolved({
        root,
        build: { outDir: path.join(fixture.dir, 'dist') }
    });

    const output = plugin.transformIndexHtml(
        [
            '@using "#card" from "./card.html"',
            '<html><body><main id="card"></main></body></html>'
        ].join('\n'),
        { server: {}, filename: entryPath }
    );

    assert.match(output, /<article>Root-relative component<\/article>/);
});