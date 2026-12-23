const [directory, portArgument = "8000"] = Deno.args;
if (!directory) {
  throw new Error("Usage: serve <directory> [port]");
}

const root = await Deno.realPath(directory);
const types: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
};

Deno.serve(
  { hostname: "[::]", port: Number(portArgument) },
  async (request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    if (
      pathname.includes("\\") ||
      pathname.includes("\0") ||
      pathname.split("/").includes("..")
    ) {
      return new Response("Not found", { status: 404 });
    }

    if (pathname.endsWith("/")) {
      pathname += "index.html";
    }
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      const path = await Deno.realPath(root + pathname);
      if (!path.startsWith(`${root}/`) || !(await Deno.stat(path)).isFile) {
        return new Response("Not found", { status: 404 });
      }
      bytes = await Deno.readFile(path);
    } catch (error) {
      if (
        error instanceof Deno.errors.NotFound ||
        error instanceof Deno.errors.NotADirectory
      ) {
        return new Response("Not found", { status: 404 });
      }
      throw error;
    }
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Content-Length": String(bytes.byteLength),
      "Content-Type":
        types[pathname.replace(/.*\./, "")] ?? "application/octet-stream",
      "Cache-Control": pathname.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
      "X-Content-Type-Options": "nosniff",
    };

    return new Response(request.method === "HEAD" ? null : bytes, { headers });
  },
);
