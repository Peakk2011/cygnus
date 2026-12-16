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

Cygnus exports a Vite plugin and lower-level helpers. Most projects only need
`cygnusPlugin()`.

## Vite plugin

Import the plugin in `vite.config.js`:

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

Creates the Cygnus Vite plugin.

```js
cygnusPlugin({
    srcRoot: '.',
    silent: false
});
```

Options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `srcRoot` | `string` | `'.'` | Component root, relative to the Vite root. An absolute path is also allowed. |
| `silent` | `boolean` | `false` | Hides copied CSS and folder messages. |

When Vite uses `root: 'src'`, the default `srcRoot: '.'` points to that folder.
Set `srcRoot` only when your component root is a subfolder of the Vite root.

## HTML processing

### `processCygnusHtml(html, options)`

Processes one HTML string and returns an HTML string. If processing fails, it
returns a Cygnus error page.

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

Options:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `isBuild` | `boolean` | `false` | Marks the call as a production build. |
| `fileDir` | `string` | `process.cwd()` | Directory used to resolve relative paths. |
| `filePath` | `string` | `fileDir/index.html` | Path used for resolving the current HTML file and component cycles. |
| `rootDir` | `string` | `process.cwd()` | Root directory allowed for component and CSS paths. |

Pass the real `fileDir`, `filePath`, and `rootDir` when processing a page that
uses files from disk.

### `copyDirWithHtml(src, dest, isBuild, rootDir)`

Copies a directory recursively. HTML files are processed by Cygnus. Other files
are copied as they are.

```js
import path from 'node:path';
import { copyDirWithHtml } from '@peakk/cygnus';

const src = path.resolve('src');
const dest = path.resolve('dist');

copyDirWithHtml(src, dest, true, src);
```

`rootDir` is optional and defaults to `src`.

### `safeResolve(baseDir, requestPath, rootDir)`

Returns an absolute path resolved from `baseDir`. It throws an error if the
resolved path is outside `rootDir`.

```js
import { safeResolve } from '@peakk/cygnus';

const projectRoot = process.cwd();
const file = safeResolve(projectRoot, './components/nav.html', projectRoot);
```

### `HAS_DECL_RE`

A regular expression that can check whether an HTML string may contain Cygnus
syntax:

```js
import { HAS_DECL_RE } from '@peakk/cygnus';

if (HAS_DECL_RE.test(html)) {
    // The HTML may need Cygnus processing.
}
```

This is a quick check. Use `processCygnusHtml()` to process the page.

## Core helpers

Import these from `@peakk/cygnus` when you need to build a custom integration.

### HTML parser helpers

| Function | Returns | Description |
| --- | --- | --- |
| `extractCalls(html)` | Array of call objects | Reads `@using` component directives before `<html>`. |
| `extractCssLinks(html)` | Array of strings | Reads paths from `@using CSS`. |
| `extractName(html)` | `{ title, favicon }` or `null` | Reads the first `@name()` directive. |
| `strip(html)` | `{ content, lang }` | Removes the page wrapper and returns its content and `<html>` attributes. |
| `stripDirectives(html)` | String | Removes Cygnus directives from a component fragment. |

`extractCalls()` returns an array with objects like these:

```js
[
    { sel: '#nav', src: './nav.html' },
    { sel: '#badge', varName: 'badge', file: null },
    { sel: '#card', varName: 'card', file: './card.html' }
]
```

### Variable helpers

| Function | Returns | Description |
| --- | --- | --- |
| `extractVars(html)` | `{ vars, ranges }` | Reads variable declarations. `vars` is a `Map`; `ranges` marks declaration text in the source. |
| `stripVars(html, ranges)` | String | Removes declarations using the ranges from `extractVars()`. |
| `interpolatePrimitives(html, vars)` | String | Replaces variable references with their values. |

`extractVars()` throws if it finds duplicate names or an unclosed `.create()`
declaration.

### Output and error helpers

`rebuild(content, lang, calls, options)` builds a full HTML document. `lang` is
the `<html>` attribute string, such as `lang="en"`. `calls` is an array of
component call objects from `extractCalls()`.

The `options` object can include:

| Option | Type | Description |
| --- | --- | --- |
| `vars` | `Map` | Variables returned by `extractVars()`. |
| `name` | `{ title, favicon }` or `null` | Page metadata returned by `extractName()`. |
| `cssLinks` | `string[]` | Stylesheet paths returned by `extractCssLinks()`. |
| `isBuild` | `boolean` | Uses build-time component loading when true. |
| `fileDir` | `string` | Directory for relative component paths. |
| `getHtmlSrc` | `string` | Runtime helper source used in development output. |

`buildErrorOverlay(error)` returns an HTML error page for an `Error`.

## Browser helpers

The `using` helper is also available as a package subpath. It fetches an HTML
file and inserts it into a page element.

```js
import using, { toggle } from '@peakk/cygnus/lib/getHTML.js';

await using('#extra-content', '/components/extra.html', {
    mode: 'append'
});

toggle('menu', 'open');
```

The first argument is a CSS selector. The second is the fetch path. The `mode`
option can be `replace`, `append`, or `prepend`. The default is `replace`.
Other options are:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `mode` | `string` | `'replace'` | Insert by replacing, appending, or prepending content. |
| `onError` | `function` | `console.error` | Called when loading fails. The error is then thrown. |
| `varName` | `string` | `null` | Load a named `*name.create(...)` fragment from the fetched file. |

The helper returns a promise for the target element. It is also available as
`globalThis.using` after this module is loaded.

Cygnus also provides `toggle(id, className)` from this module. It finds an
element by ID or class name, without a dot, and toggles a CSS class. The default
class is `active`.

For installation and a working project example, see
[Getting Started](./getting-started.md). For directive examples, see the
[Syntax Reference](./syntax.md).

<hr>
<br>

<img src='../assets/cygnus-group.png' width="100%">

<table width="100%">
  <tr>
    <td><i>Made by Peakk2011</i></td>
    <td align="right">
      <img src="../assets/logo-peakk.png" width="60">
    </td>
  </tr>
</table>