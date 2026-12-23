import {
  checkSupport,
  createKernel,
  type CreateKernelOptions,
  download,
  type DownloadProgress,
  type KernelHandle,
  loadKernelModule,
} from "unkernel/web";

import type { Program } from ":program";

export type Software = Readonly<{
  name: string;
  version: string;
  homepage: string;
}>;

type Image = Software &
  Readonly<{
    id: string;
    file: string;
    additional_software?: readonly Software[];
  }>;

type Language = Readonly<{
  id: string;
  name: string;
  images: readonly string[];
  memory?: number;
  file: string;
  command: readonly string[];
  run?: readonly string[];
  code: string;
}>;

export type Evaluation = Readonly<{
  kernelURL: string;
  bucketURL: string;
  images: readonly Image[];
  program: Program;
  memoryMiB: number;
  timeoutSeconds: number;
  outputKiB: number;
  run: AbortController;
  onStatus: (text: string) => void;
  onDownload: (progress: DownloadProgress) => void;
  write: Record<"stdout" | "stderr", (text: string) => void>;
}>;

type Template = CreateKernelOptions & { worker: true };

export async function loadLanguages(bucketURL: string): Promise<{
  images: readonly Image[];
  languages: readonly Language[];
}> {
  const response = await fetch(`${bucketURL}/languages.json`, {
    cache: "no-cache",
  });

  return response.json();
}

const WORD = /(?:[^\s"']|"[^"]*"|'[^']*'|["'])+/g;
const QUOTED = /"([^"]*)"|'([^']*)'/g;

function words(text: string): string[] {
  return (text.match(WORD) ?? []).map((word) => word.replace(QUOTED, "$1$2"));
}

function commands(
  { command, file, run }: Language,
  options: readonly string[] = [],
  args: readonly string[] = [],
): string[][] {
  return run
    ? [
        [...command, ...options, file],
        [...run, ...args],
      ]
    : [[...command, ...options, file, ...args]];
}

let kernel: WebAssembly.Module | undefined;
const disks: Record<string, string> = {};
const templates: Record<string, Template> = {};

async function writeFile(vm: KernelHandle, file: string, input: string) {
  // as far as I can tell, unkernel doesn't support writing files directly.
  // Between cat and dd, dd was slightly faster.
  const { exitCode, stderr } = await vm.exec("dd", [`of=${file}`], { input });
  if (exitCode !== 0) {
    throw new Error(`Failed to write ${file}: ${stderr}`);
  }
}

async function prepare(
  language: Language,
  {
    kernelURL,
    bucketURL,
    images,
    memoryMiB,
    run: { signal },
    onStatus,
    onDownload,
  }: Evaluation,
): Promise<Template> {
  const { name, file, code } = language;
  const { ok, problems } = await checkSupport();
  if (!ok) {
    throw new Error(`Unsupported browser: ${problems.join("; ")}`);
  }

  onStatus(`Downloading ${name}`);
  const load = { signal, onProgress: onDownload };
  const fetchImage = async (file: string) => {
    const bytes = await download(`${bucketURL}/images/${file}`, {
      ...load,
      fetch: { cache: "default" },
    });
    return URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>]));
  };
  kernel ??= await loadKernelModule(kernelURL, load);
  for (const { id, file } of images) {
    if (id === "base" || language.images.includes(id)) {
      disks[id] ??= await fetchImage(file);
    }
  }

  onStatus(`Starting ${name}`);
  const options: Template = {
    kernel,
    distro: disks.base,
    disks: language.images.map((id) => ({
      kind: "http",
      url: disks[id],
      readOnly: true,
    })),
    memoryMiB,
    worker: true,
  };
  const vm = await createKernel({ ...options, signal });
  try {
    await writeFile(vm, file, code);
    for (const [command, ...args] of commands(language)) {
      const warmup = await vm.exec(command, args, { signal });
      if (warmup.exitCode !== 0) {
        throw new Error(`${name} failed to start: ${warmup.stderr}`);
      }
    }
    return {
      ...options,
      restore: await vm.snapshot({ stop: true, dropCaches: false }),
    };
  } finally {
    await vm.stop();
  }
}

export async function evaluate(
  language: Language,
  evaluation: Evaluation,
): Promise<string> {
  const { program, run, onStatus, write } = evaluation;
  const { id, file } = language;
  if (templates[id]?.memoryMiB !== evaluation.memoryMiB) {
    templates[id] = await prepare(language, evaluation);
  }

  onStatus("Running");
  const started = performance.now();
  const vm = await createKernel({ ...templates[id], signal: run.signal });
  run.signal.addEventListener("abort", () => vm.stop());
  const timeout = setTimeout(
    () => run.abort("Timed out"),
    evaluation.timeoutSeconds * 1000,
  );

  try {
    const code = [program.header, program.code, program.footer];
    await writeFile(vm, file, code.filter(Boolean).join("\n"));

    let remaining = evaluation.outputKiB * 1024;
    const execute = async ([command, ...args]: string[], input: string) => {
      const child = await vm.spawn(command, args, { pty: false });
      new Blob([input])
        .stream()
        .pipeTo(child.stdin)
        .catch(() => {});

      const show = (stream: "stdout" | "stderr") => {
        const decoder = new TextDecoder();
        return child[stream].pipeTo(
          new WritableStream({
            write(chunk) {
              const kept = chunk.subarray(0, remaining);
              remaining -= kept.length;
              write[stream](decoder.decode(kept, { stream: true }));
              if (remaining === 0) {
                run.abort("Output exceeded limit");
              }
            },
          }),
        );
      };
      await Promise.all([show("stdout"), show("stderr")]);
      return child.ended;
    };

    const [first, second] = commands(
      language,
      words(program.options),
      words(program.args),
    );
    let end = await execute(first, second ? "" : program.input);
    if (second && end.type === "exit" && end.code === 0) {
      end = await execute(second, program.input);
    }
    run.signal.throwIfAborted();
    const time = `${((performance.now() - started) / 1000).toFixed(2)} s`;
    switch (end.type) {
      case "exit":
        return `Exited with code ${end.code} in ${time}`;
      case "signal":
        return `Killed by signal ${end.signal} after ${time}`;
      default:
        throw new Error("The virtual machine stopped unexpectedly");
    }
  } finally {
    clearTimeout(timeout);
    await vm.stop();
  }
}
