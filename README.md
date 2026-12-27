<p align="center">
  <img src="./assets/logo.png" alt="Cygnus logo" width="380">
</p>

<h3 align="center">A lightweight HTML preprocessor<br>for native HTML components</h3>

<br>

<img src="./assets/cygnus.png" alt="Cygnus preview">

<h4 align="center">Make HTML self-reliant with reusable components, without frontend frameworks.</h4>

<hr>

Cygnus is not a framework. It just a HTML preprocessor to solve the complexity of the tools despite the scope of the work not being all that significant.

Most websites don't need heavy frameworks. Yet building even a simple site often requires complex tools and dependencies larger than the project itself.

This HTML preprocessor somewhere between plain HTML and frameworks like vue or etc. It adds features that plain HTML doesn't have, without forcing you to change how you write HTML. 

## What it does

- **Components**: Reuse HTML across pages.
- **CSS**: Inject stylesheets directly.
- **Variables**: Create reusable templates.
- **Events**: Use `@when` to update HTML in response to DOM events.
- **Native HTML**: No syntax changes.
- **Vite**: Simple plugin integration.

## Install Cygnus

```bash
npm install @peakk/cygnus
```

Cygnus works as a Vite plugin

```js
import { defineConfig } from 'vite';
import { cygnusPlugin } from '@peakk/cygnus';

export default defineConfig({
    plugins: [cygnusPlugin()]
});
```

See the [Documentation](./docs/README.md) for setup, syntax, and API reference.
The [Syntax Reference](./docs/syntax.md#when-for-event-driven-updates) documents
`@when`, including supported commands and current limitations.

LICENSE : [MIT](./LICENSE.md)

<hr>

<table width="100%">
  <tr>
    <td valign="top"><i>Made by Peakk2011</i></td>
    <td align="right">
      <img src="./assets/logo-peakk.png" width="60">
    </td>
  </tr>
</table>