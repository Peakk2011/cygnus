<table width="500px">
    <tr>
        <td valign="top">
            <img src="../assets/logo4grid.png" width="80">
        </td>
        <td align="left" valign="top">
            <strong style='font-size: 20px;'>Syntax</strong>
            <br>
            <i style='font-size: 16px;'>"Cygnus Syntax"</i>
        </td>
        <td align="right" valign="top">
            <a href='README.md'>➔ Back</a>
        </td>
    </tr>
</table>

<hr>

<!-- Body -->

Cygnus adds a small set of directives to regular HTML. It reads these
directives when Vite serves or builds the page.

## Page structure

Put page directives before the opening `<html>` tag:

```html
@name('My Site')
@using "#site-nav" from "./components/nav.html"

<html lang="en">
<body>
    <header id="site-nav"></header>
    <main>
        <h1>Welcome</h1>
    </main>
</body>
</html>
```

The selector in `@using` must match an element in the page. Cygnus replaces the
element's contents with the component.

## `@name()` for the page title

```html
@name('My Site')
```

You can add a favicon as the second value:

```html
@name('My Site', './favicon.svg')
```

Cygnus creates a document head with the title and optional favicon. If your page
already has a `<head>`, Cygnus leaves it as written.

Set the page language on the `<html>` element:

```html
<html lang="en">
```

Cygnus keeps this value in the output. If it is missing, the default is `en`.

## `@using` for HTML components

Create a component in a separate HTML file:

```html
<!-- src/components/nav.html -->
<nav>
    <a href="/">Home</a>
    <a href="/about.html">About</a>
</nav>
```

Load it into a matching element:

```html
@using "#site-nav" from "./components/nav.html"

<html>
<body>
    <header id="site-nav"></header>
</body>
</html>
```

The file path is relative to the HTML file with the directive. Component files
can contain their own `@using` directives. Cygnus resolves nested components
recursively. Cycles are reported as errors, and nesting is limited to 32 levels.

### Selectors

Use one of these selector forms:

```html
@using "#main-nav" from "./nav.html"
@using ".card-list" from "./cards.html"
@using "header" from "./header.html"
@using "[data-slot=footer]" from "./footer.html"
```

Cygnus supports an ID, a class, a tag name, or one attribute selector. It does
not support full CSS selectors such as descendant selectors. Each directive
fills the first matching element, so use a different target for each component
placement.

## `@using CSS` for stylesheets

```html
@using CSS "./styles/site.css"
```

Put the directive before `<html>`. The path is relative to the HTML file. Cygnus
adds a stylesheet link to the page head. This directive adds a link. It does not
bundle or minify the CSS through Vite.

## Primitive variables

Declare a string or number, then use its name with `*`:

```html
*title = 'My Portfolio';
*year = 2026;

<html>
<body>
    <h1>*title</h1>
    <small>Copyright *year</small>
</body>
</html>
```

Cygnus replaces the references and removes the declarations from the output.
Variable names can use letters, numbers, underscores, and Unicode letters.
Variable values are inserted as written. Do not use untrusted input as a value.

## Reusable HTML variables

Use `.create()` to declare an HTML fragment:

```html
*badge.create(<span class="badge">New</span>)

@using "#first-badge" from *badge
@using "#second-badge" from *badge

<html>
<body>
    <div id="first-badge"></div>
    <div id="second-badge"></div>
</body>
</html>
```

Use a different target selector for each placement. Variables are defined in
the HTML file where they are declared.

You can also read a named HTML variable from another file:

```html
@using "#product-card" from *card in "./components/card.html"
```

The referenced file must declare `*card.create(...)`.

## `toggle()` for a class

Cygnus provides a small helper for toggling a class by element ID or class name:

```html
<button onclick="toggle('menu')">Menu</button>
<nav id="menu">...</nav>
```

The default class is `active`. Pass a second value to choose another class:

```html
<button onclick="toggle('menu', 'open')">Menu</button>
```

## Current limits

Cygnus does not currently provide component props, slots, loops, or conditional
templates. Use regular HTML and JavaScript for page behavior.

For functions you can call from JavaScript, see the
[API Reference](./api.md). To install and run Cygnus, see
[Getting Started](./getting-started.md).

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