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

## `@when` for event-driven updates

`@when` describes “when this element receives this event, do these commands”.
Write it directly in an HTML file: Cygnus validates its syntax at build time
and generates a small runtime script. This is another Cygnus directive alongside
`@name()`, `@using`, `@using CSS`, and `*name.create(...)`. The generated
`@when` script is included only on pages that use `@when`; other Cygnus
processing on pages without `@when` is unchanged. Commands run from left to
right, top to bottom, in the order written.

### Reference and parameter order

The basic form is:

```text
@when(target, event, command, command, ...)
```

| Position | Type | Meaning |
| --- | --- | --- |
| 1. `target` | `Id` | Element whose event triggers the commands, such as `"#save"` |
| 2. `event` | `DomEvent` string | DOM event name, such as `"click"` or `"dblclick"` |
| 3 onward | command | Commands to run sequentially |

Every command puts the destination first, then the content or action, then
optional choices. This follows the existing `@using` convention:

```js
using("#view", *about)                 // where, then what
href("https://example.com", "_blank") // what, then option
```

The equivalent existing directive is `@using "#view" from *about`.

### Type reference

```ts
type Id       = `#${string}`;  // element ID, for example "#view"
type Var      = `*${string}`;  // variable name, written without quotes
type File     = string;        // for example "./components/cards.html"
type Html     = string;        // raw HTML fragment, for example "<p>hi</p>"
type Url      = `https://${string}` | `./${string}` | `/${string}`;
type Target   = Id;            // document/window targets are not supported
type DomEvent = string;        // DOM event name, for example "click"
```

There are three ways to identify the content used by `using()`:

```text
*name                 variable in the current file
*name, "file"         named variable declared in another file
"file"                all content from another file
```

### Full reference grammar

This is the complete syntax discussed for the reference. The implementation
status of each command is listed below:

```text
when      := "@when" "(" target "," event "," command { "," command } ")"
command   := using | disappear | remove | create | href | wait | copy

using     := "using"     "(" Id "," ( Var [ "," File ] | File ) ")"
disappear := "disappear" "(" Id ")"
remove    := "remove"    "(" Var ")"
create    := Var ".create" "(" Html ")"
href      := "href"      "(" Url [ "," ( "_self" | "_blank" ) ] ")"
wait      := "wait"      "(" number ")"
copy      := "copy"      "(" Id ")"
```

| Command | Status |
| --- | --- |
| `using`, `disappear`, `remove`, `create`, `href` | Implemented |
| `wait(ms)` | Proposed; not currently implemented |
| `copy(id)` | Proposed; not currently implemented |

The target type is currently only `Id`. The possible extension
`Target = Id | "document" | "window"` is proposed but not implemented. The
event argument is required. Event names are passed to the browser as written,
so Cygnus does not currently warn about misspellings such as `"dbclick"`.
There are no conditions, loops, nested `@when` directives, or callbacks.

### Commands

| Command | Behavior | Build-time validation |
| --- | --- | --- |
| `using(slot, source[, file])` | Replaces the slot contents with a variable, named variable from a file, or a file's contents. Existing contents are replaced. | Slot must exist; referenced variable/file must exist. |
| `disappear(slot)` | Empties the slot but keeps its variable available for later `using()`. | Slot must exist. |
| `remove(*var)` | Permanently removes a variable. Any slot currently displaying it is emptied too. | Variable must exist. |
| `*name.create(html)` | Creates a variable at runtime from a raw HTML fragment. | Variable names must be unique in the file. |
| `href(url[, target])` | Navigates to the URL in the current tab by default. Target may be `"_self"` or `"_blank"`. | URL must start with `https://`, `./`, or `/`. |
| `wait(ms)` | Proposed: pause before running subsequent commands. | Not implemented; `ms` is not currently accepted. |
| `copy(id)` | Proposed: copy an element's text. | Not implemented. |

`"_blank"` opens a new tab with `noopener`. `using()` supports all three
content forms above:

```html
using("#view", *about)
using("#view", *card, "./components/cards.html")
using("#view", "./components/home.html")
```

For cross-file variables, the third `using()` argument is the path to the file
that declares the variable. Paths are resolved relative to the HTML file that
contains the `@when` directive and must remain inside the configured project
root. A file argument without a variable inserts the file's content.

### Runtime behavior

Cygnus listens for events at `document` and checks whether the event originated
on the target element or one of its descendants. This event delegation keeps
triggers working when they are inserted or replaced dynamically. A slot that
has not been populated with `using()` starts empty.

`disappear()` and `remove()` have different meanings: the former temporarily
hides content by emptying a slot, while the latter destroys the variable and
clears every slot displaying it. After `disappear()`, the same variable can be
inserted again. After `remove()`, declare it again with `.create()` before
using it.

Commands run sequentially. There is no `wait()` command in the current
implementation, so each supported command completes before the next one
starts. Repeated events each start their own command sequence; there is no
cancel/restart policy because asynchronous `wait()` is not implemented. Use
regular JavaScript for timers, clipboard access, conditions, loops, or
document/window-level events.

### Example: switch between two views

```html
*home.create(<div><h1>Home</h1><button id="contact-btn">Contact</button></div>)
*contact.create(<div><h1>Contact</h1><button id="back-btn">Back</button></div>)

@when("#contact-btn", "click",
    disappear("#page1"),
    using("#page2", *contact)
)

@when("#back-btn", "click",
    disappear("#page2"),
    using("#page1", *home)
)

@using "#page1" from *home

<html>
<body>
    <div id="page1"></div>
    <div id="page2"></div>
</body>
</html>
```

### Example: create, display, then remove

```html
@when("#show-toast", "click",
    *toast.create(<div class="toast__body">Copied</div>),
    using("#toast-area", *toast),
    disappear("#toast-area"),
    remove(*toast)
)

<html>
<body>
    <button id="show-toast">Show toast</button>
    <div id="toast-area"></div>
</body>
</html>
```

This example shows the supported commands and ordering. `disappear()` empties
the slot immediately; it does not wait. The following `remove()` permanently
deletes the variable. To display a toast for a timed duration, use regular
JavaScript until a wait command is implemented.

### HTML parentheses and escaping

HTML inside `*name.create(...)` may contain balanced parentheses, including
parentheses in text and attributes. Escape an unmatched closing parenthesis as
`\)`:

```html
@when("#show-note", "click",
    *note.create(<p>(note) with an escaped close \)</p>),
    using("#note-slot", *note)
)
```

Nested commands such as `using("#slot", disappear("#other"))` are not allowed.
`.create(...)` accepts raw HTML, not another `@when` directive or a command.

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