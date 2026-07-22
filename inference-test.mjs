// Can the volar/tsc dts path infer types for UNANNOTATED gts exports?
// (isolatedDeclarations requires annotations; dropping that is the potential win)
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname } from "node:path";
import { Preprocessor } from "content-tag";
import { build } from "tsdown";

const files = {
  "src-inf/plain.gts": `// NO type annotation on the export
export const Plain = <template>
  <span>plain</span>
</template>;
`,
  "src-inf/index.ts": `export { Plain } from "./plain.gts";\n`,
};

const processor = new Preprocessor();
const GTS = /\.gts$/;

for (const [p, c] of Object.entries(files)) {
  await mkdir(dirname(p), { recursive: true });
  await writeFile(p, c);
}
await rm("dist-inf", { recursive: true, force: true });

const gtsPlugin = {
  name: "gts:content-tag",
  transform: {
    order: "pre",
    filter: { id: GTS },
    handler(code, id) {
      return { code: processor.process(code, { filename: id }).code, moduleType: "ts" };
    },
  },
};

await build({
  config: false,
  entry: ["src-inf/index.ts"],
  outDir: "dist-inf",
  format: "esm",
  sourcemap: false,
  report: false,
  external: [/^@ember\//, /^@glimmer\//],
  plugins: [{
    name: "prepend",
    options(opt) {
      opt.plugins = [gtsPlugin, opt.plugins];
    },
  }],


  dts: {
    generator: process.argv[2] ?? "tsc",
    customLanguages: [{
      extensionPatterns: [GTS],
      tsFileExtensionInfos: [{ extension: "gts", isMixedContent: true, scriptKind: 7 }],
      toTsFilename: (id) => id.replace(GTS, ".gts.ts"),
    }],
  },
});

for (const f of (await readdir("dist-inf")).sort()) {
  if (f.endsWith(".d.mts") || f.endsWith(".d.ts")) {
    console.log(`----- dist-inf/${f} -----`);
    console.log(await readFile(`dist-inf/${f}`, "utf8"));
  }
}
