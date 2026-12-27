<table width="500px">
    <tr>
        <td valign="top">
            <img src="../assets/logo4grid.png" width="80">
        </td>
        <td align="left" valign="top">
            <strong style='font-size: 20px;'>API</strong>
            <br>
            <i style='font-size: 16px;'>"Cygnus API's"</i>
        </td>
        <td align="right" valign="top">
            <a href='README.md'>➔ Back</a>
        </td>
    </tr>
</table>

<hr>

<!-- body -->

Cygnus exports a vite plugin and some lower-level helpers so the most projects only need `cygnusPlugin()`

## Vite plugin

Copy this code and paste into `vite.config.js`:

```js
import { defineConfig } from 'vite';
import { cygnusPlugin } from '@peakk/cygnus';

export default defineConfig({
    root: 'src',
    build: {
        outDir: '../dist',
        emptyOutDir: true
    },
    plugins: [cygnusPlugin()]
});
```

### `cygnusPlugin(options)`

Makes the Vite plugin

```js
cygnusPlugin({
    srcRoot: '.',
    silent: false
});
```

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `srcRoot` | `string` | `'.'` | Where your components live at. Relative to the vite root then absolute path works too |
| `silent` | `boolean` | `false` | Hide the copied CSS and folder messages |

Vite `root: 'src'` + default `srcRoot: '.'` points at `src`. only set `srcRoot` if your components are in a subfolder of the vite root

## HTML processing
<!-- HTML Lookmaxxing -->

### `processCygnusHtml(html, options)`

Takes one html string, gives back one html string. if it fails, you get a cygnus error page back

```js
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { processCygnusHtml } from '@peakk/cygnus';

const filePath = path.resolve('src/index.html');
const projectRoot = path.dirname(filePath);
const source = readFileSync(filePath, 'utf8');

const output = processCygnusHtml(source, {
    fileDir: projectRoot,
    filePath,
    rootDir: projectRoot,
    isBuild: true
});
```

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `isBuild` | `boolean` | `false` | says this is a production build |
| `fileDir` | `string` | `process.cwd()` | folder used to resolve relative paths |
| `filePath` | `string` | `fileDir/index.html` | path of the current html file. used to resolve it and catch component cycles |
| `rootDir` | `string` | `process.cwd()` | root folder that component and css paths are allowed to be in |

If the page uses files from disk, pass the real `fileDir`, `filePath` and `rootDir`

### `copyDirWithHtml(src, dest, isBuild, rootDir)`

Copies a folder recursively. html files go through cygnus. everything else is copied as is.

```js
import path from 'node:path';
import { copyDirWithHtml } from '@peakk/cygnus';

const src = path.resolve('src');
const dest = path.resolve('dist');

copyDirWithHtml(src, dest, true, src);
```

`rootDir` is optional. defaults to `src`

### `safeResolve(baseDir, requestPath, rootDir)`

Give back an absolute path from `baseDir`. throws if the path ends up outside `rootDir`.

```js
import { safeResolve } from '@peakk/cygnus';

const projectRoot = process.cwd();
const file = safeResolve(projectRoot, './components/nav.html', projectRoot);
```

### `HAS_DECL_RE`

This is a regex, quick check for whether an html string might have cygnus syntax:

```js
import { HAS_DECL_RE } from '@peakk/cygnus';

if (HAS_DECL_RE.test(html)) {
    // The HTML may need Cygnus processing.
}
```

Only a quick check. use `processCygnusHtml()` to actually process the page

## core helpers

import these from `@peakk/cygnus` when you build your own integration.

### HTML parser helpers

| Function | Returns | Description |
| --- | --- | --- |
| `extractCalls(html)` | array of call objects | reads the `@using` component directives before `<html>` |
| `extractWhenCalls(html)` | array of event-rule objects | parses `@when` targets, event names and ordered commands |
| `extractCssLinks(html)` | array of strings | reads the paths from `@using CSS` |
| `extractName(html)` | `{ title, favicon }` or `null` | reads the first `@name()` |
| `stripWhen(html)` | string | masks `@when` directives. source positions stay the same. |
| `strip(html)` | `{ content, lang }` | removes the page wrapper. gives back the content and the `<html>` attributes |
| `stripDirectives(html)` | string | removes cygnus directives from a component fragment |

`extractCalls()` gives back objects like these:

```js
[
    { sel: '#nav', src: './nav.html' },
    { sel: '#badge', varName: 'badge', file: null },
    { sel: '#card', varName: 'card', file: './card.html' }
]
```

`extractWhenCalls()` gives back objects with `target`, `event` and `commands`, + `start` and `end` offsets from the source

- `target` is an id like `"#save"`
- `event` is a string handed to the dom exactly as written
- `commands` stay in source order

It only checks syntax. `processCygnusHtml()` is the one that checks the slots and variables exist and resolves file paths

Command Shapes :

```js
{ type: 'using', slot: '#view', name: 'card', file: null }
{ type: 'using', slot: '#view', name: 'card', file: './components/card.html' }
{ type: 'using', slot: '#view', name: null, file: './components/home.html' }
{ type: 'disappear', slot: '#view' }
{ type: 'remove', name: 'card' }
{ type: 'create', name: 'toast', html: '<p>Copied</p>' }
{ type: 'href', url: 'https://example.com', target: '_blank' }
```

the current parser doesn't accept `wait` or `copy`. it needs an element id and an explicit event string. `"document"` and `"window"` as targets don't work yet

at runtime cygnus puts listeners on `document` and checks if the event came from the target or something inside it. so triggers inside inserted html still work. no inline attributes.

- `using()` replaces what's in the slot.
- `disappear()` clears the slot. the variable stays.
- `remove()` deletes the variable and clears every slot showing it.
- `href()` takes `https://`, `./` and `/` urls. `_blank` uses `noopener`.

pages without `@when` don't get the runtime script.

### variable helpers

| Function | Returns | Description |
| --- | --- | --- |
| `extractVars(html)` | `{ vars, ranges }` | reads variable declarations. `vars` is a `Map`. `ranges` marks the declaration text in the source. |
| `stripVars(html, ranges)` | string | removes declarations using the `ranges` from `extractVars()`. |
| `interpolatePrimitives(html, vars)` | string | swaps variable references for their values. |

`extractVars()` throws on duplicate names or a `.create()` that never closes.

### output and error helpers

`rebuild(content, lang, calls, options)` builds a full html document.

- `lang` is the `<html>` attribute string, like `lang="en"`
- `calls` is the array from `extractCalls()`

`options` can have:

| Option | Type | Description |
| --- | --- | --- |
| `vars` | `Map` | variables from `extractVars()`. |
| `name` | `{ title, favicon }` or `null` | page title and favicon from `extractName()`. |
| `cssLinks` | `string[]` | stylesheet paths from `extractCssLinks()`. |
| `isBuild` | `boolean` | loads components at build time when true. |
| `fileDir` | `string` | folder for relative component paths. |
| `getHtmlSrc` | `string` | runtime helper source used in dev output. |
| `whenCalls` | internal compiled rules | runtime rules and variable scopes made by `processCygnusHtml()`. |

`buildErrorOverlay(error)` gives back an html error page for an `Error`.

## browser helpers

`using` is also a package subpath. it fetches an html file and puts it into an element on the page.

```js
import using, { toggle } from '@peakk/cygnus/lib/getHTML.js';

await using('#extra-content', '/components/extra.html', {
    mode: 'append'
});

toggle('menu', 'open');
```

first arg is a css selector. second is the fetch path. options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `mode` | `string` | `'replace'` | `replace`, `append` or `prepend`. |
| `onError` | `function` | `console.error` | called when loading fails. the error is thrown after. |
| `varName` | `string` | `null` | loads a named `*name.create(...)` fragment from the fetched file. |

returns a promise for the target element. also on `globalThis.using` after the module loads.

`toggle(id, className)` comes from the same module. finds an element by id or class name (no dot) and toggles a css class. default class is `active`.

for install and a working project, see [Getting Started](./getting-started.md). for directive examples, see the [Syntax Reference](./syntax.md).

<hr>
<br>

<img src='../assets/cygnus-group.png' width="100%">

<table width="100%">
  <tr>
    <!-- Pug (Jade) MOGGED by Peakk2011 -->
    <td><i>Made by Peakk2011</i></td>
    <td align="right">
      <img src="../assets/logo-peakk.png" width="60">
    </td>
  </tr>
</table>