// Ember `.gts` through tsdown's dts pipeline, using only content-tag (the
// real ember preprocessor) — no ember-specific rolldown plugin.
//
// The .gts sources are the strings below; they're written to src/ and built
// with tsdown's JS API. Everything is printed: the TypeScript that content-tag
// produces, then the emitted .js/.d.ts (or the error).
//
//   node repro.mjs           # both variants
//   node repro.mjs oxc       # dts via generator: "oxc" (isolated declarations) — ember's real pipeline
//   node repro.mjs tsc       # dts via generator: "tsc"
//
// Both variants use `dts.customLanguages` (rolldown-plugin-dts main @ e9ffcfb,
// via pkg.pr.new override — the volarPlugins -> customLanguages rework).
//
// The fixture covers the shapes ember libraries actually have:
//   - a template-only component (badge.gts)
//   - a component VALUE-importing another component into its template, plus a
//     TYPE-ONLY .gts -> .gts import (card.gts) — type-only means the runtime
//     graph alone never materializes the imported module's types
//   - a .ts entry re-exporting values and types from .gts modules

import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { Preprocessor } from "content-tag";
import { build } from "tsdown";

const files = {
  "src/badge.gts": `import type { TOC } from "@ember/component/template-only";

export interface BadgeSignature {
  Element: HTMLSpanElement;
  Blocks: { default: [] };
}

export const Badge: TOC<BadgeSignature> = <template>
  <span class="badge" ...attributes>{{yield}}</span>
</template>;
`,

  "src/card.gts": `import type { TOC } from "@ember/component/template-only";
import { Badge } from "./badge.gts";
import type { BadgeSignature } from "./badge.gts";

export interface CardSignature {
  Element: HTMLDivElement;
  Blocks: { default: [] };
}

export const cardBadge: TOC<BadgeSignature> = Badge;

export const Card: TOC<CardSignature> = <template>
  <div class="card" ...attributes><Badge>{{yield}}</Badge></div>
</template>;
`,

  "src/index.ts": `export { Badge, type BadgeSignature } from "./badge.gts";
export { Card, type CardSignature, cardBadge } from "./card.gts";
`,
};

const processor = new Preprocessor();

function gts() {
  return {
    name: "gts:content-tag",
    transform: {
      order: "pre",
      filter: { id: /\.gts$/ },
      handler(code, id) {
        const output = processor.process(code, { filename: id }).code;

        print(`content-tag output: ${basename(id)}`, output);

        return { code: output, moduleType: "ts" };
      },
    },
  };
}

const GTS = /\.gts$/;

const gtsLanguage = {
  extensionPatterns: [GTS],
  tsFileExtensionInfos: [{ extension: "gts", isMixedContent: true, scriptKind: 7 /* Deferred */ }],
  toTsFilename: (id) => id.replace(GTS, ".gts.ts"),
};

const variants = {
  // ember's real pipeline: isolated declarations, no typechecker
  oxc: { generator: "oxc", customLanguages: [gtsLanguage] },
  tsc: { generator: "tsc", customLanguages: [gtsLanguage] },
};

// the demo's ordering pattern: make the gts transform run before dts's
function prepend(plugin) {
  return {
    name: `prepend:${plugin.name}`,
    options(opt) {
      opt.plugins = [plugin, opt.plugins];
    },
  };
}

function print(title, content) {
  console.log(`\n----- ${title} -----`);
  console.log(String(content).trimEnd());
}

async function run(name) {
  const outDir = `dist-${name}`;

  console.log(`\n===== variant: ${name} =====`);

  try {
    await build({
      config: false,
      entry: ["src/index.ts"],
      outDir,
      format: "esm",
      sourcemap: false,
      report: false,
      external: [/^@ember\//],
      plugins: [prepend(gts())],
      dts: variants[name],
    });

    for (const file of (await readdir(outDir)).sort()) {
      print(`${outDir}/${file}`, await readFile(join(outDir, file), "utf8"));
    }
  } catch (error) {
    print(`variant ${name} FAILED`, error?.message ?? error);
  }
}

for (const [path, contents] of Object.entries(files)) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, contents);
}

const only = process.argv[2];

for (const name of only ? [only] : Object.keys(variants)) {
  await rm(`dist-${name}`, { recursive: true, force: true });
  await run(name);
}
