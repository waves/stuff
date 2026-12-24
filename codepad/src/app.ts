import "//codepad/src/components:code-editor";
import { AnsiWriter } from "//codepad/src/util:ansi";

import {
  createProgram,
  decodeProgram,
  EditorMode,
  encodeProgram,
  joinSource,
} from ":program";
import { evaluate, loadLanguages } from ":runtime";

import type { CodeEditor } from "//codepad/src/components:code-editor";

import type { Software } from ":runtime";

const bucketURL =
  document.querySelector("code-runner")?.getAttribute("bucket") ?? "";
const status = document.querySelector("output") as HTMLOutputElement;
const { images, languages } = await loadLanguages(bucketURL).catch((err) => {
  status.value = `Failed to load languages: ${err}`;
  throw err;
});

const link = location.hash.slice(1) || localStorage.program;
const program =
  link &&
  (await decodeProgram(link).catch(() => {
    status.value = "Failed to parse URL";
  }));
const saved: Record<string, string> = {
  language: "cpython3",
  ...localStorage,
  ...program,
};

const byteFormat = new Intl.NumberFormat("en-US", {
  style: "unit",
  unit: "byte",
  unitDisplay: "long",
});

function describeBytes(code: string): string {
  const trimmed = code.replace(/\n$/, "");
  const size = byteFormat.format(new TextEncoder().encode(trimmed).length);
  return trimmed === code ? size : `${size} + newline`;
}

function swap(from: HTMLButtonElement, to: HTMLButtonElement) {
  to.disabled = false;
  if (document.activeElement === from) {
    to.focus();
  }
  from.disabled = true;
}

function softwareItem({ name, version, homepage }: Software): HTMLLIElement {
  const link = document.createElement("a");
  link.href = homepage;
  link.textContent = name;
  const item = document.createElement("li");
  item.append(link, ` ${version}`);
  return item;
}

class CodeRunner extends HTMLElement {
  #language = languages[0];
  #edited = false;
  #tabMovesFocus = false;
  #saveTimer = 0;
  #split = { merged: "", parts: ["", "", ""] };

  readonly #kernelURL = this.getAttribute("kernel") ?? "";
  readonly #select = this.querySelector("[name=language]") as HTMLSelectElement;
  readonly #runButton = this.querySelector("#run") as HTMLButtonElement;
  readonly #stopButton = this.querySelector("#stop") as HTMLButtonElement;
  readonly #status = this.querySelector("output") as HTMLOutputElement;
  readonly #progress = this.querySelector("progress") as HTMLProgressElement;
  readonly #editors = this.querySelectorAll<CodeEditor>("code-editor");
  readonly #code = this.querySelector("[name=code]") as CodeEditor;
  readonly #mode = this.querySelector("#mode") as HTMLSelectElement;
  readonly #golfPanels = this.querySelectorAll<HTMLElement>("details.source");
  readonly #bytes = this.querySelector("#bytes") as HTMLElement;
  readonly #input = this.querySelector("#input") as HTMLTextAreaElement;
  readonly #command = this.querySelector("#command") as HTMLElement;
  readonly #file = this.querySelector("#file") as HTMLElement;
  readonly #stdout = this.querySelector("#stdout") as HTMLElement;
  readonly #stderr = this.querySelector("#stderr") as HTMLElement;
  readonly #software = this.querySelector("#software") as HTMLUListElement;
  readonly #memory = this.querySelector("[name=memory]") as HTMLSelectElement;
  readonly #settingsForm = this.querySelector("#settings") as HTMLFormElement;

  connectedCallback() {
    this.#select.append(
      ...languages.map(({ id, name }) => new Option(name, id)),
    );

    // attribution!!!!
    this.#software.append(
      ...images
        .flatMap((image) => [image, ...(image.additional_software ?? [])])
        .toSorted((a, b) => a.name.localeCompare(b.name))
        .map(softwareItem),
    );

    for (const field of this.querySelectorAll<HTMLSelectElement>("[name]")) {
      field.value = saved[field.name] ?? field.value;
      if (field.value) {
        field.closest("details")?.setAttribute("open", "");
      }
    }
    this.#select.selectedIndex = Math.max(this.#select.selectedIndex, 0);
    this.#language = languages[this.#select.selectedIndex];
    this.#code.value = saved.code ?? this.#language.code;
    if (
      program &&
      (program.editorMode === EditorMode.GOLF ||
        program.header ||
        program.footer)
    ) {
      this.#mode.value = EditorMode[EditorMode.GOLF];
    }
    this.#showLanguage();
    this.#showGolf();

    for (const button of this.querySelectorAll<HTMLElement>("[data-dialog]")) {
      const dialog = this.querySelector(
        `#${button.dataset.dialog}`,
      ) as HTMLDialogElement;
      button.addEventListener("click", () => dialog.showModal());
    }

    this.#runButton.addEventListener("click", () => this.#evaluate());

    this.addEventListener("input", ({ target }) => {
      const { name, value } = target as HTMLSelectElement;
      if (
        target !== this.#mode &&
        this.#settingsForm.contains(target as Node)
      ) {
        localStorage[name] = value;
        return;
      }
      if (target === this.#select) {
        if (!this.#edited) {
          this.#reset();
        }
        this.#showLanguage();
      } else if (target === this.#mode) {
        this.#convertSource();
      } else {
        this.#edited = true;
      }
      this.#showGolf();
      clearTimeout(this.#saveTimer);
      this.#saveTimer = setTimeout(() => this.#save(), 250);
    });

    window.addEventListener("hashchange", () => location.reload());

    this.addEventListener("keydown", (event) => this.#handleKey(event), true);

    this.addEventListener("pointerdown", () => {
      this.#tabMovesFocus = false;
    });
  }

  #reset() {
    for (const field of this.querySelectorAll<HTMLInputElement>(
      "main [name]",
    )) {
      field.value = "";
    }
    this.#code.value = this.#language.code;
  }

  get #editorMode() {
    return EditorMode[this.#mode.value as keyof typeof EditorMode];
  }

  get #isGolf() {
    return this.#editorMode === EditorMode.GOLF;
  }

  #convertSource() {
    const parts = Array.from(this.#editors, ({ value }) => value);
    if (!this.#isGolf) {
      this.#split = { merged: joinSource(parts), parts };
      this.#replaceSource(["", this.#split.merged, ""]);
    } else if (this.#code.value === this.#split.merged) {
      this.#replaceSource(this.#split.parts);
    }
  }

  #replaceSource(parts: readonly string[]) {
    for (const [index, editor] of this.#editors.entries()) {
      editor.replace(parts[index]);
    }
  }

  #showGolf() {
    const golf = this.#isGolf;
    for (const panel of this.#golfPanels) {
      panel.hidden = !golf;
    }
    this.#bytes.hidden = !golf;
    this.#bytes.textContent = describeBytes(this.#code.value);
  }

  #showLanguage() {
    const isExample = this.#code.value === this.#language.code;
    this.#language = languages[this.#select.selectedIndex];
    const { command, file, run, memory = 0, code } = this.#language;
    if (isExample) {
      this.#code.value = code;
    }
    this.#command.textContent = command.join(" ");
    this.#file.textContent = run ? `${file} && ${run.join(" ")}` : file;
    for (const option of this.#memory.options) {
      option.disabled = Number(option.value) < memory;
      option.selected = localStorage.memory
        ? option.value === localStorage.memory
        : option.defaultSelected;
    }
    if (this.#memory.selectedOptions[0].disabled) {
      this.#memory.value = String(memory);
    }
    for (const editor of this.#editors) {
      editor.show(file.split(".")[1]);
    }
  }

  #program() {
    const fields = this.querySelectorAll<HTMLInputElement>("[name]");
    return createProgram({
      ...Object.fromEntries(
        Array.from(fields, ({ name, value }) => [name, value]),
      ),
      editorMode: this.#editorMode,
    });
  }

  async #save() {
    const link = await encodeProgram(this.#program());
    localStorage.program = link;
    history.replaceState(null, "", `#${link}`);
  }

  #handleKey(event: KeyboardEvent) {
    if (event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      this.#runButton.click();
    } else if (event.key === "Tab") {
      const target = event.composedPath()[0] as HTMLElement;
      const isInput = target === this.#input;
      this.#tabMovesFocus ||= !isInput && !target.isContentEditable;
      if (this.#tabMovesFocus) {
        event.stopPropagation();
      } else if (isInput && !event.shiftKey) {
        event.preventDefault();
        document.execCommand("insertText", false, "\t");
      }
    } else if (event.key !== "Shift") {
      this.#tabMovesFocus = event.key === "Escape";
    }
  }

  async #evaluate() {
    const run = new AbortController();

    this.#stopButton.onclick = () => run.abort("Stopped");
    swap(this.#runButton, this.#stopButton);
    const settings = new FormData(this.#settingsForm);
    try {
      const stdout = new AnsiWriter(this.#stdout);
      const stderr = new AnsiWriter(this.#stderr);

      this.#status.value = await evaluate(this.#language, {
        kernelURL: this.#kernelURL,
        bucketURL,
        images,
        program: this.#program(),
        memoryMiB: Number(settings.get("memory")),
        timeoutSeconds: Number(settings.get("timeout")),
        outputKiB: Number(settings.get("output")),
        run,
        onStatus: (text) => {
          this.#status.value = text;
        },
        onDownload: ({ loaded, total, done }) => {
          this.#progress.hidden = done;
          this.#progress.removeAttribute("value");
          if (total) {
            this.#progress.max = total;
            this.#progress.value = loaded;
          }
        },
        write: {
          stdout: (text) => stdout.write(text),
          stderr: (text) => stderr.write(text),
        },
      });
    } catch (err) {
      this.#status.value = String(run.signal.reason ?? err);
    } finally {
      this.#progress.hidden = true;
      swap(this.#stopButton, this.#runButton);
    }
  }
}

customElements.define("code-runner", CodeRunner);
