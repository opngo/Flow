# React Bits (vendored)

The three backdrop effects in Flow are **React Bits** components, copied
verbatim and unmodified:

| File | Component | Source |
| --- | --- | --- |
| `CRTWarp.jsx` + `CRTWarp.css` | CRT Warp | <https://reactbits.dev/c/backgrounds/crt-warp> |
| `Dither.jsx` + `Dither.css` | Dither | <https://reactbits.dev/c/backgrounds/dither> |
| `WebThreads.jsx` + `WebThreads.css` | Web Threads | <https://reactbits.dev/c/backgrounds/web-threads> |

They come from <https://github.com/DavidHDev/react-bits>, under
`src/content/Backgrounds/<Component>/`.

## Rules for this directory

- **Do not edit these files.** They are a copy of upstream so that a bug in the
  effect can be told apart from a bug in Flow, and so the copy can be diffed
  against a newer release. Flow's side of the integration lives in
  `src/lib/effects.ts` (the prop registry) and `src/components/Backdrop.tsx`
  (the mount point).
- They are `.jsx` on purpose: upstream writes them in JavaScript, and rewriting
  them in TypeScript would make that diff impossible. `tsconfig.json` sets
  `allowJs` (with `checkJs` off) so they are included and imported without
  being re-typed.
- To update: replace the file from upstream, then check `src/lib/effects.ts`
  against the props table on the component's docs page.

## Licence

React Bits is MIT + Commons Clause, © David Haz —
<https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md>:

> MIT License with Commons Clause … The Software is provided "as is", without
> warranty of any kind … The Commons Clause restricts **selling** the Software;
> using it inside an application is permitted.

Flow uses them unmodified inside its own interface and does not sell them.
