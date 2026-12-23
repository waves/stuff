import nunjucks from "nunjucks";

const [template, data, assetsPath, assetsDirectory, stylesheetPath, output] =
  Deno.args;
const assets: Record<string, string> = JSON.parse(
  await Deno.readTextFile(assetsPath),
);
const stylesheet = await Deno.readTextFile(stylesheetPath);

const environment = new nunjucks.Environment(null, {
  autoescape: true,
  throwOnUndefined: true,
});
environment.addGlobal("asset", (name: string) => {
  if (!Object.hasOwn(assets, name)) {
    throw new Error(`Unknown static asset: ${name}`);
  }
  return `/${assetsDirectory}${assets[name]}`;
});
environment.addGlobal("stylesheet", stylesheet);

const html = environment.renderString(
  await Deno.readTextFile(template),
  JSON.parse(await Deno.readTextFile(data)),
);

await Deno.writeTextFile(output, html);
