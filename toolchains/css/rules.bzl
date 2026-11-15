load("//deno:node.bzl", "NodePackageTSet")
load(
    "//typescript:rules.bzl",
    "TypeScriptLibTSet",
    "TypeScriptLibraryInfo",
    "TypeScriptModule",
    "TypeScriptModuleTSet",
)
load(":defs.bzl", "CssToolchainInfo")

def _css_bundle_impl(ctx: AnalysisContext) -> list[Provider]:
    css_toolchain = ctx.attrs._css_toolchain[CssToolchainInfo]

    if ctx.attrs.outfile:
        outfile = ctx.attrs.outfile
    else:
        outfile = ctx.label.name
        if not outfile.endswith(".css"):
            outfile += ".css"
    output = ctx.actions.declare_output(outfile)

    bundle = cmd_args(
        [css_toolchain.lightningcss, "--bundle"],
        hidden = ctx.attrs.srcs,
    )
    if ctx.attrs.minify:
        bundle.add("--minify")
    if ctx.attrs.targets != []:
        bundle.add("--targets", ", ".join(ctx.attrs.targets))
    if ctx.attrs.sourcemap:
        bundle.add("--sourcemap")
    bundle.add("--output-file", output.as_output(), ctx.attrs.entrypoint)

    ctx.actions.run(
        bundle,
        category = "css_bundle",
        identifier = ctx.label.name,
    )

    return [DefaultInfo(default_output = output)]

css_bundle = rule(
    impl = _css_bundle_impl,
    attrs = {
        "entrypoint": attrs.source(
            doc = "The CSS entrypoint.",
        ),
        "minify": attrs.bool(
            default = False,
            doc = "Minify the output.",
        ),
        "outfile": attrs.option(
            attrs.string(),
            default = None,
            doc = "The output filename. Defaults to the rule name with a .css extension.",
        ),
        "sourcemap": attrs.bool(
            default = False,
            doc = "Emit a sourcemap next to the output.",
        ),
        "srcs": attrs.list(
            attrs.source(),
            default = [],
            doc = "Additional source files available to the bundler.",
        ),
        "targets": attrs.list(
            attrs.string(),
            default = [],
            doc = "Browser targets as browserslist queries.",
        ),
        "_css_toolchain": attrs.default_only(
            attrs.toolchain_dep(
                default = "toolchains//:css",
                providers = [CssToolchainInfo],
            ),
        ),
    },
)

def _css_stylesheet_impl(ctx: AnalysisContext) -> list[Provider]:
    css_toolchain = ctx.attrs._css_toolchain[CssToolchainInfo]

    output = ctx.actions.declare_output(ctx.label.name, dir = True)

    cmd = cmd_args(
        [
            "sh",
            "-c",
            r"""
lightningcss=$1
entry=$2
output=$3

mkdir -p "$output"

"$lightningcss" --bundle --minify "$entry" \
    --output-file="$BUCK_SCRATCH_PATH/main.css"

cat > "$output/index.js" << EOF
const rules = "$(sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' "$BUCK_SCRATCH_PATH/main.css")";
const stylesheet = new CSSStyleSheet();
stylesheet.replaceSync(rules);
export default stylesheet;
EOF

cat > "$output/index.d.ts" << EOF
declare const stylesheet: CSSStyleSheet;
export default stylesheet;
EOF
""",
            "--",
            css_toolchain.lightningcss,
            ctx.attrs.src,
            output.as_output(),
        ]
    )

    ctx.actions.run(cmd, category = "bundle", identifier = ctx.label.name)

    return [
        DefaultInfo(default_output = output),
        TypeScriptLibraryInfo(
            lib = ctx.actions.tset(TypeScriptLibTSet, value = ["dom"]),
            packages = ctx.actions.tset(NodePackageTSet),
            transpiled = ctx.actions.tset(
                TypeScriptModuleTSet,
                value = TypeScriptModule(
                    main = "index",
                    specifier = "{}//{}:{}".format(
                        ctx.label.cell,
                        ctx.label.package,
                        ctx.label.name,
                    ),
                    transpiled = output,
                ),
            ),
        ),
    ]

css_stylesheet = rule(
    impl = _css_stylesheet_impl,
    attrs = {
        "src": attrs.one_of(
            attrs.source(),
            attrs.arg(),
            doc = "The stylesheet.",
        ),
        "_css_toolchain": attrs.default_only(
            attrs.toolchain_dep(
                default = "toolchains//:css",
                providers = [CssToolchainInfo],
            ),
        ),
    },
)
