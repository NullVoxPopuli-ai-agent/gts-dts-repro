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

## Results

### rolldown-plugin-dts main @ e9ffcfb (`customLanguages` rework, via pkg.pr.new override)

| variant | dts mode | result |
| --- | --- | --- |
| `oxc` | `generator: "oxc"` (isolated declarations) + `customLanguages` — what ember v2 libraries actually use | ✅ correct declarations, 72ms |
| `tsc` | `generator: "tsc"` + `customLanguages` | ✅ correct declarations (~1.1s) |

Two caveats:

- **Ordering**: under tsdown the gts transform must be *prepended* via an
  `options` hook (as the demo does). As a plain user plugin it lands after
  `dts()`, whose transform then captures the raw `.gts` — the oxc generator
  fails with a confusing parse error ("Unterminated regular expression").
- **Inference** (`node inference-test.mjs tsc|oxc`): an unannotated
  `<template>` export comes out as `declare const Plain: boolean;` under the
  tsc generator — silently wrong (plain tsc has no template semantics; real
  inference would need glint's volar language plugins). The oxc generator
  correctly errors with TS9010. Annotations stay required either way.

### Released versions (tsdown 0.22.13 / rolldown-plugin-dts 0.27.13, no override)

| variant | dts mode | result |
| --- | --- | --- |
| tsc + `volarPlugins` (pre-rework API) | ✅ |
| `isolatedDeclarations: true` (no extension mapping available) | ❌ `MISSING_EXPORT` on the entry's type re-exports |

The fixture covers the shapes ember libraries actually have: a template-only
component, a component value-importing another into its template, a type-only
`.gts` → `.gts` import, and a `.ts` entry re-exporting values and types from
`.gts` modules.
