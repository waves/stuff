import { File, registerCustomTheme } from "@pierre/diffs";
import { Editor } from "@pierre/diffs/edit";

import type { BaseCodeOptions, SupportedLanguages } from "@pierre/diffs";

// NOTE: defined in //codepad/styles:alabaster.css
const THEME = "alabaster";
registerCustomTheme(
  THEME,
  async () => ({
    name: THEME,
    appearance: "light",
    cssVariables: { prefix: "--code-" },
    style: {
      "editor.active_line.background": "line",
      players: [{ cursor: "cursor", selection: "selection" }],
      syntax: {
        boolean: "constant",
        comment: "comment",
        constant: "constant",
        number: "constant",
        operator: "operator",
        punctuation: "punctuation",
        string: "string",
      },
    },
  }),
  "zed",
);

const OPTIONS: BaseCodeOptions = {
  disableFileHeader: true,
  preferredHighlighter: "highlights",
  theme: { light: THEME, dark: THEME },
  unsafeCSS: `
    [data-code] { display: flex; height: 100%; overflow: auto; }
    [data-gutter], [data-content] { align-content: start; }
    [data-content] { flex: 1 0 max-content; }
  `,
};

export class CodeEditor extends HTMLElement {
  readonly name = this.getAttribute("name") ?? "";
  value = "";

  readonly #editor = new Editor("file", {
    onAttach: () => {
      this.querySelector("diffs-container")
        ?.shadowRoot?.querySelector("[data-content]")
        ?.setAttribute("aria-description", "Press Escape, then Tab to leave");
    },
    onChange: () => {
      this.value = this.#editor.getText();
      this.dispatchEvent(new Event("input", { bubbles: true }));
    },
  });
  #language = "";
  #file?: File;

  connectedCallback() {
    if (this.#language) {
      this.show(this.#language);
    }
  }

  disconnectedCallback() {
    this.#file?.cleanUp();
  }

  replace(value: string) {
    if (value !== this.value) {
      this.value = value;
      this.show(this.#language);
    }
  }

  show(language: string) {
    this.#language = language;
    this.#file?.cleanUp();
    this.#file = new File(OPTIONS);
    this.#file.render({
      file: {
        name: this.getAttribute("label") ?? "",
        lang: language as SupportedLanguages,
        contents: this.value,
      },
      containerWrapper: this,
    });
    this.#editor.edit(this.#file);
  }
}

customElements.define("code-editor", CodeEditor);
