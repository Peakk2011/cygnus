import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { extractName, extractWhenCalls, stripDirectives } from '../cygnus/lib/parse.js';
import { extractVars } from '../cygnus/lib/vars.js';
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

test('parses nested create HTML, commas, and escaped closing parentheses', () => {
    const source = String.raw`@when("#go", "click", *toast.create(<p>(note), escaped\)</p><!-- comment ) , -->), using("#slot", *toast))`;
    const [call] = extractWhenCalls(source);

    assert.equal(call.target, '#go');
    assert.equal(call.event, 'click');
    assert.deepEqual(call.commands, [
        { type: 'create', name: 'toast', html: '<p>(note), escaped)</p><!-- comment ) , -->' },
        { type: 'using', slot: '#slot', name: 'toast', file: null }
    ]);
    assert.equal(extractVars(source).vars.has('toast'), false);

    assert.deepEqual(
        extractWhenCalls('@when("#go", "click", href("https://example.com", "_blank"))')[0].commands,
        [{ type: 'href', url: 'https://example.com', target: '_blank' }]
    );
    assert.throws(() => extractWhenCalls('@when("#go", "click", wait(10))'), /unsupported @when command/);
    assert.throws(() => extractWhenCalls('@when("#go", "click", copy("#source"))'), /unsupported @when command/);
    assert.throws(() => extractWhenCalls('@when("document", "DOMContentLoaded", using("#slot", *toast))'), /target must be an element ID/);
    assert.throws(() => extractWhenCalls('@when("#go", "click", href("javascript:alert(1)"))'), /invalid href URL/);
    assert.equal(extractWhenCalls('@when("#go", "dbclick", using("#slot", *card))')[0].event, 'dbclick');
});

test('leaves pages without @when untouched', () => {
    const html = '<html><body><p>Plain HTML</p></body></html>';
    assert.equal(processCygnusHtml(html), html);
});

test('extracts @name metadata without global regex state and strips multiple names', () => {
    const page = '@name("My App")\n<html><head></head><body></body></html>';
    assert.deepEqual(extractName(page), { title: 'My App', favicon: null });
    assert.match(processCygnusHtml(page, { isBuild: true }), /<title>My App<\/title>/);
    assert.deepEqual(extractName('@name("First", "./first.svg")'), {
        title: 'First',
        favicon: './first.svg'
    });

    assert.equal(
        stripDirectives('@name("First") @name("Second") <p>Content</p>'),
        '  <p>Content</p>'
    );
});

test('compiles @when rules in dev and build and delegates dynamic element events', (t) => {
    const fixture = createFixture();
    t.after(() => fixture.cleanup());
    const entryPath = fixture.write('src/index.html', '');
    const input = [
        '*toast.create(<p>Toast</p>)',
        '@when("#show", "click", using("#slot", *toast), using("#slot-two", *toast))',
        '@when("#hide", "click", disappear("#slot"))',
        '@when("#clear", "click", remove(*toast))',
        '@when("#link", "click", href("https://example.com", "_blank"))',
        '@when("#ephemeral", "click", *ephemeral.create(<b>New</b>), using("#ephemeral-slot", *ephemeral), remove(*ephemeral))',
        '<html><body>',
        '<button id="show"><span id="child">Show</span></button>',
        '<button id="hide">Hide</button>',
        '<button id="clear">Clear</button>',
        '<button id="link">Open link</button>',
        '<button id="ephemeral">Create and remove</button>',
        '<div id="slot"></div>',
        '<div id="slot-two"></div>',
        '<div id="ephemeral-slot"></div>',
        '</body></html>'
    ].join('\n');
    const options = {
        fileDir: path.dirname(entryPath),
        filePath: entryPath,
        rootDir: path.dirname(entryPath)
    };
    const dev = processCygnusHtml(input, { ...options, isBuild: false });
    const build = processCygnusHtml(input, { ...options, isBuild: true });

    assert.equal(dev, build);
    assert.doesNotMatch(build, /@when\("#(?:show|clear)"/);
    assert.match(build, /document\.addEventListener\(rule\.event/);

    class FakeNode {
        constructor(children = []) {
            this.children = children;
        }

        contains(other) {
            return this === other || this.children.some(child => child.contains(other));
        }
    }
    class FakeElement extends FakeNode {
        constructor(id, children = []) {
            super(children);
            this.id = id;
            this.innerHTML = '';
        }

        replaceChildren() {
            this.innerHTML = '';
        }
    }
    const child = new FakeElement('child');
    const show = new FakeElement('show', [child]);
    const hide = new FakeElement('hide');
    const clear = new FakeElement('clear');
    const link = new FakeElement('link');
    const ephemeral = new FakeElement('ephemeral');
    const slot = new FakeElement('slot');
    const slotTwo = new FakeElement('slot-two');
    const ephemeralSlot = new FakeElement('ephemeral-slot');
    const elements = new Map([show, child, hide, clear, link, ephemeral, slot, slotTwo, ephemeralSlot].map(element => [element.id, element]));
    const listeners = new Map();
    const opened = [];
    const document = {
        addEventListener(name, callback) {
            listeners.set(name, [...(listeners.get(name) || []), callback]);
        },
        getElementById(id) {
            return elements.get(id) || null;
        }
    };
    const script = build.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
    vm.runInNewContext(script, {
        document,
        window: { open(...args) { opened.push(args); }, location: { assign() {} } },
        Node: FakeNode
    });

    listeners.get('click')[0]({ target: child });
    assert.equal(slot.innerHTML, '<p>Toast</p>');
    assert.equal(slotTwo.innerHTML, '<p>Toast</p>');
    listeners.get('click')[1]({ target: hide });
    assert.equal(slot.innerHTML, '');
    assert.equal(slotTwo.innerHTML, '<p>Toast</p>');
    listeners.get('click')[0]({ target: child });
    assert.equal(slot.innerHTML, '<p>Toast</p>');
    listeners.get('click')[2]({ target: clear });
    assert.equal(slot.innerHTML, '');
    assert.equal(slotTwo.innerHTML, '');
    listeners.get('click')[3]({ target: link });
    assert.deepEqual(opened, [['https://example.com', '_blank', 'noopener']]);
    listeners.get('click')[4]({ target: ephemeral });
    listeners.get('click')[4]({ target: ephemeral });
    assert.equal(ephemeralSlot.innerHTML, '');
});

test('compiles @when sources from component files and checks slots at build time', (t) => {
    const fixture = createFixture();
    t.after(() => fixture.cleanup());
    const entryPath = fixture.write('src/index.html', '');
    fixture.write('src/dynamic.html', [
        '*remote.create(<aside>Remote card</aside>)',
        '<p>Whole-file content</p>'
    ].join('\n'));
    fixture.write('src/card.html', [
        '*card.create(<article>Card</article>)',
        '@when("#show-card", "click", using("#view", *card))',
        '@when("#show-remote", "click", using("#view", *remote, "./dynamic.html"))',
        '@when("#show-file", "click", using("#view", "./dynamic.html"))',
        '<button id="show-card">Show card</button>',
        '<button id="show-remote">Show remote</button>',
        '<button id="show-file">Show file</button>'
    ].join('\n'));

    const output = processCygnusHtml([
        '@using "#card" from "./card.html"',
        '<html><body><main id="card"></main><div id="view"></div></body></html>'
    ].join('\n'), {
        fileDir: path.dirname(entryPath),
        filePath: entryPath,
        rootDir: path.dirname(entryPath),
        isBuild: true
    });
    assert.match(output, /Card/);
    assert.match(output, /Remote card/);
    assert.match(output, /Whole-file content/);
    assert.match(output, /"event":"click"/);

    const invalid = processCygnusHtml([
        '@when("#show-card", "click", using("#missing", *card))',
        '*card.create(<article>Card</article>)',
        '<html><body><button id="show-card"></button><div data-id="missing"></div></body></html>'
    ].join('\n'), {
        fileDir: path.dirname(entryPath),
        filePath: entryPath,
        rootDir: path.dirname(entryPath),
        isBuild: true
    });
    assert.match(invalid, /no element matches.*#missing/);
});