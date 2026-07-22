# gts-dts-repro

Ember `.gts` through tsdown's dts pipeline, using only
[content-tag](https://github.com/embroider-build/content-tag) (the real ember
preprocessor) — no ember-specific rolldown plugin. Repro for
[sxzz/rolldown-plugin-dts#260](https://github.com/sxzz/rolldown-plugin-dts/issues/260).

The `.gts` sources are plain strings in `repro.mjs`; the script writes them to
`src/`, builds via tsdown's JS API, and prints everything to the console:
content-tag's TypeScript output, then the emitted `.js`/`.d.ts` (or the
error).

```sh
pnpm install
node repro.mjs        # both variants
node repro.mjs id     # dts via isolatedDeclarations (oxc) — ember's real pipeline
node repro.mjs volar  # dts via tsc + volarPlugins (extensionPatterns/toTsFilename)
```

## Results (tsdown 0.22.13 / rolldown-plugin-dts 0.27.13)

| variant | dts mode | result |
| --- | --- | --- |
| `volar` | tsc + `volarPlugins` (the [rolldown-plugin-dts-virtual-file](https://github.com/sxzz/rolldown-plugin-dts-virtual-file) approach, applied to `.gts`) | ✅ correct declarations, including the type-only `.gts` → `.gts` import |
| `id` | `isolatedDeclarations: true` (oxc) — what ember v2 libraries actually use | ❌ `MISSING_EXPORT: "BadgeSignature" is not exported by "src/badge.gts"` on the entry's type re-exports |

The fixture covers the shapes ember libraries actually have: a template-only
component, a component value-importing another into its template, a type-only
`.gts` → `.gts` import, and a `.ts` entry re-exporting values and types from
`.gts` modules.

## Bonus: can the tsc/volar path infer unannotated exports?

No — `node inference-test.mjs` exports a `<template>` component **without** a
type annotation through the `volar` setup (ember-source types wired in). The
declaration comes out as `declare const Plain: boolean;` — silently wrong. So
annotations (the isolatedDeclarations discipline) remain required either way;
template-aware inference would need glint's volar language plugins, not just
extension mapping.
