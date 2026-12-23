import { StreamTokenizer } from "@pierre/highlights";
import { cssVariables } from "@pierre/highlights/themes";

const PLAIN = '{"color":"var(--code-foreground)"}';
// NOTE: matches contain-intrinsic-height in //codepad/styles:main.css
const LINES_PER_BLOCK = 1000;
const ESC = "\x1b";
// NOTE: include trailing \r so that write never turns it into \r\n
const PARTIAL_ESCAPE = new RegExp(
  String.raw`\r*(${ESC}(\[[0-?]*[ -/]*|\]\P{Cc}*${ESC}?|[ -/]*))?$`,
  "u",
);

type Line = ReturnType<StreamTokenizer["pushCode"]>[number];

export class AnsiWriter {
  readonly #target: Element;
  readonly #tokenizer = new StreamTokenizer({
    lang: "ansi",
    themes: { light: cssVariables },
    cssVariablePrefix: "--code-",
  });

  #block: Element;
  #beforeLine: Node | null = null;
  #newlines = 0;
  #partial = "";
  #plain = "";
  #returned = false;

  constructor(target: Element) {
    this.#target = target;
    target.replaceChildren();
    this.#block = this.#addBlock();
  }

  write(chunk: string) {
    const text = this.#partial + chunk;
    const end = text.search(PARTIAL_ESCAPE);
    this.#partial = text.slice(end);
    // the tokenizer only emits complete lines, so add a newline to flush the
    // last one
    const [continued, ...added] = this.#tokenizer.pushCode(
      text.slice(0, end) + "\n",
    );
    if (continued) {
      this.#render(this.#applyReturns(continued, () => this.#clearLine()));
    }

    for (const [i, line] of added.entries()) {
      this.#startLine();
      if (i === added.length - 1) {
        this.#flush();
        this.#beforeLine = this.#block.lastChild;
      }
      this.#render(this.#applyReturns(line));
    }

    this.#flush();
  }

  #addBlock(): Element {
    return this.#target.appendChild(document.createElement("div"));
  }

  #flush() {
    this.#block.append(this.#plain);
    this.#plain = "";
  }

  #startLine() {
    this.#plain += "\n";
    this.#newlines += 1;
    this.#returned = false;
    if (this.#newlines % LINES_PER_BLOCK === 0) {
      this.#flush();
      this.#block = this.#addBlock();
    }
  }

  #clearLine() {
    while (this.#block.lastChild !== this.#beforeLine) {
      this.#block.lastChild?.remove();
    }
  }

  #applyReturns(line: Line, onOverwrite?: () => void): Line {
    let visible: Line = [];
    for (const token of line) {
      for (const [i, content] of token.content.split("\r").entries()) {
        this.#returned ||= i > 0;
        if (!content) {
          continue;
        }
        // TODO: this replaces the whole line after \r. Should we behave more
        // like a terminal?
        if (this.#returned) {
          this.#returned = false;
          visible = [];
          onOverwrite?.();
        }
        visible.push({ ...token, content });
      }
    }

    return visible;
  }

  #render(line: Line) {
    for (const { content, htmlStyle } of line) {
      if (JSON.stringify(htmlStyle) === PLAIN) {
        this.#plain += content;
        continue;
      }

      this.#flush();
      const span = document.createElement("span");
      Object.assign(span.style, htmlStyle);
      span.append(content);
      this.#block.append(span);
    }
  }
}
