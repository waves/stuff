load("@toolchains//typescript:defs.bzl", "TypeScriptBundleInfo")
load("//tools/reflink:defs.bzl", "reflink_dir")

TARGETS = ["chrome142", "firefox140", "safari18", "ios18"]
CSS_TARGETS = ["chrome >= 142", "firefox >= 140", "safari >= 18", "ios_saf >= 18"]
ASSETS_DIRECTORY = "assets"

def _nunjucks_template_impl(ctx):
    nunjucks_template = ctx.attrs._nunjucks_template[RunInfo]
    stylesheet = ctx.attrs.stylesheet[DefaultInfo].default_outputs[0]

    output = ctx.actions.declare_output("index.html")
    data = ctx.actions.write_json("context.json", ctx.attrs.context)

    ctx.actions.run(
        cmd_args(nunjucks_template, ctx.attrs.src, data, ctx.attrs.assets[TypeScriptBundleInfo].urls, ASSETS_DIRECTORY, stylesheet, output.as_output()),
        category = "nunjucks_render",
    )

    return [DefaultInfo(default_output = output)]

nunjucks_template = rule(
    impl = _nunjucks_template_impl,
    attrs = {
        "assets": attrs.dep(providers = [TypeScriptBundleInfo]),
        "context": attrs.dict(attrs.string(), attrs.any(), default = {}),
        "src": attrs.source(),
        "stylesheet": attrs.dep(providers = [DefaultInfo]),
        "_nunjucks_template": attrs.default_only(
            attrs.exec_dep(
                default = "//codepad/tools:nunjucks_template",
                providers = [RunInfo],
            ),
        ),
    },
)

def _serve_files_impl(ctx):
    assets = ctx.attrs.assets[TypeScriptBundleInfo]
    directory = ctx.actions.declare_output("site", dir = True)

    reflink_dir(
        ctx.actions,
        ctx.attrs._reflinker[RunInfo],
        directory.as_output(),
        [(assets.directory, ASSETS_DIRECTORY)] + [(dep[DefaultInfo].default_outputs[0], path) for path, dep in ctx.attrs.files.items()],
    )

    return [
        DefaultInfo(default_output = directory),
        RunInfo(args = cmd_args(ctx.attrs._serve[RunInfo], directory)),
    ]

serve_files = rule(
    impl = _serve_files_impl,
    attrs = {
        "assets": attrs.dep(providers = [TypeScriptBundleInfo]),
        "files": attrs.dict(attrs.string(), attrs.dep(providers = [DefaultInfo])),
        "_reflinker": attrs.default_only(
            attrs.exec_dep(
                default = "//tools/reflink:reflink",
                providers = [RunInfo],
            ),
        ),
        "_serve": attrs.default_only(
            attrs.exec_dep(
                default = "//codepad:serve",
                providers = [RunInfo],
            ),
        ),
    },
)
