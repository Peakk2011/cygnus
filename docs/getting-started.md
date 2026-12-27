<table width="500px">
    <tr>
        <td valign="top">
            <img src="../assets/logo4grid.png" width="80">
        </td>
        <td align="left" valign="top">
            <strong style='font-size: 20px;'>Getting Started</strong>
            <br>
            <i style='font-size: 16px;'>"Getting started with Cygnus"</i>
        </td>
        <td align="right" valign="top">
            <a href='README.md'>➔ Back</a>
        </td>
    </tr>
</table>

<hr>

<!-- Body -->

## What you need

- Node.js 18 or newer for Vite 6; Vite 7 and 8 require Node.js 20.19+ or
  22.12+
- npm 7 or newer
- Vite 6, 7, or 8

## 1. Create a project and install Cygnus

```bash
mkdir my-cygnus-site
cd my-cygnus-site
npm init -y
npm install @peakk/cygnus
```

Cygnus uses Vite as a peer dependency. npm 7 and newer installs a compatible
Vite version automatically if your project does not already have one. If you
want to manage Vite explicitly, install it with:

```bash
npm install -D vite@^8
```

An existing Vite 6, 7, or 8 installation can be used as-is.

## 2. Add project scripts

Add these scripts to the `scripts` section of `package.json`:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  }
}
```

## 3. Configure Vite

Create `vite.config.js` in the project root:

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

Here, `src` is the Vite root. The plugin resolves component paths relative to the
HTML file that contains each `@using` directive.

## 4. Create your first page and component

Create this file structure:

```text
my-cygnus-site/
├── vite.config.js
└── src/
    ├── index.html
    └── components/
        └── nav.html
```

In `src/components/nav.html`, write ordinary HTML:

```html
<nav>
    <a href="/">Home</a>
    <a href="#about">About</a>
</nav>
```

In `src/index.html`, declare the component before the `<html>` element, then
provide an element whose selector matches the directive:

```html
@name('My Cygnus Site')
@using "#site-nav" from "./components/nav.html"

<html lang="en">
<body>
    <header id="site-nav"></header>
    <main>
        <h1>Hello, Cygnus</h1>
        <section id="about">
            <p>This page is built from reusable HTML.</p>
        </section>
    </main>
</body>
</html>
```

Cygnus resolves `@using` during HTML transformation, so the component is part of
the HTML output in both development and production builds.

## 5. Start the development server

```bash
npm run dev
```

Open the local URL printed by Vite. To create and preview a production build:

```bash
npm run build
npm run preview
```

Vite writes the production site to `dist/`.

## Next steps

- Continue with the [Syntax Reference](./syntax.md) to learn about directives,
  components, variables, and event-driven `@when` commands.
- See the [API Reference](./api.md) for the plugin and exported helpers.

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