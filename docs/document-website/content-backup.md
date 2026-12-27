# Cygnus Docs — content outline backup

This is a Markdown outline of the topics in the previous documentation site. The rebuilt website starts with short placeholders; use this list when restoring or expanding the full explanations.

## 1. Overview

- What Cygnus is: a small HTML preprocessor and Vite plugin.
- Reuse HTML fragments while keeping native HTML as the source and output.
- Main capabilities: HTML components, CSS links, variables, generated document head, the `toggle()` runtime helper, and `@when` event-driven HTML updates.
- The documentation site is built with Cygnus.

## 2. Install

- Install `@peakk/cygnus` and Vite.
- Register `cygnusPlugin()` in `vite.config.js`.
- Configure Vite scripts and the HTML source root.
- Add `@name()` to a first HTML page and run the development server or production build.

## 3. Components

- Put reusable markup in ordinary HTML files.
- Use `@using "#selector" from "./component.html"` to inject a fragment.
- Keep the target selector in the page and the component file focused on its fragment.
- Use `@using CSS "./file.css"` to link a stylesheet through Cygnus.
- Development loads component content through the helper; production injects it at build time.

## 4. Variables

- Create reusable markup with `*name.create(...)` and insert it with `@using`.
- Reference a variable declared in another file.
- Use primitive values for small replacements.
- Keep variables small and move larger structures into component files.

## 5. API reference

- Main exports: `cygnusPlugin()`, `processCygnusHtml()`, `copyDirWithHtml()`, `safeResolve()`, and `HAS_DECL_RE`.
- Low-level parsing and rebuilding helpers, including `extractCalls()`, `extractCssLinks()`, `extractName()`, `extractVars()`, `interpolatePrimitives()`, and `rebuild()`.
- Plugin options: `srcRoot` and `silent`.

## 6. Runtime

- Cygnus can provide a small browser `toggle()` helper when it appears in the page.
- Toggle an element by id or class and optionally choose the class name.
- Use it for simple CSS states, not complex application state.
- `@when` registers delegated DOM event handlers and runs commands from left to right.
- Supported commands: `using`, `disappear`, `remove`, `*name.create(...)`, and `href`.
- `disappear` clears a slot but retains the variable; `remove` deletes the variable and clears any slot displaying it.
- Only element ID event targets are implemented. `document`/`window`, `wait`, and `copy` remain unsupported proposals.
- Pages without `@when` do not receive its generated runtime script.
