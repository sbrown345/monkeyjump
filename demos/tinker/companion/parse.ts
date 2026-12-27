export class ScriptError extends Error {
  constructor(message: string, readonly line: number) { super(message); }
}


export interface Fn {
  name: string;
  params: { target: Pattern; otherwise?: Expr }[];
  body: Stmt[];
  line: number;
}

export type Pattern =
  | { kind: "name"; name: string; line: number }
  | { kind: "list"; items: (Pattern | null)[]; line: number }
  | { kind: "fields"; fields: { key: string; target: Pattern }[]; line: number };

export type Expr = { line: number; grouped?: boolean } & (
  | { kind: "number"; value: number }
  | { kind: "string"; value: string; from?: number; to?: number }
  | { kind: "literal"; value: true | false | null }
  | { kind: "name"; name: string }
  | { kind: "template"; texts: string[]; values: Expr[] }
  | { kind: "array"; items: { value: Expr; spread: boolean }[] }
  | { kind: "object"; fields: { key: string; value: Expr }[]; from?: number }
  | { kind: "function"; fn: Fn }
  | { kind: "unary"; op: "-" | "+" | "!" | "~" | "typeof"; value: Expr }
  | { kind: "binary"; op: string; left: Expr; right: Expr }
  | { kind: "logical"; op: "&&" | "||" | "??"; left: Expr; right: Expr }
  | { kind: "choose"; test: Expr; yes: Expr; no: Expr }
  | { kind: "assign"; op: string; target: Expr; value: Expr }
  | { kind: "step"; by: 1 | -1; before: boolean; target: Expr }
  | { kind: "call"; callee: Expr; args: Expr[]; optional: boolean }
  | { kind: "field"; object: Expr; key: string; optional: boolean }
  | { kind: "index"; object: Expr; index: Expr }
);

export type Stmt = { line: number } & (
  | { kind: "declare"; constant: boolean; items: { target: Pattern; value?: Expr }[] }
  | { kind: "function"; fn: Fn }
  | { kind: "do"; value: Expr }
  | { kind: "if"; test: Expr; yes: Stmt; no?: Stmt }
  | { kind: "for"; first?: Stmt; test?: Expr; next: Expr[]; body: Stmt }
  | { kind: "each"; keys: boolean; constant: boolean; target: Pattern; list: Expr; body: Stmt }
  | { kind: "while"; test: Expr; body: Stmt; after: boolean }
  | { kind: "switch"; value: Expr; cases: { test?: Expr; body: Stmt[] }[] }
  | { kind: "block"; body: Stmt[] }
  | { kind: "return"; value?: Expr }
  | { kind: "break" } | { kind: "continue" }
);

interface Token { type: "name" | "number" | "string" | "mark" | "end"; text: string; value?: number; line: number; newLine: boolean; start: number; end: number }

const MARKS = [">>>=", "===", "!==", "**=", "<<=", ">>=", ">>>", "...", "&&=", "||=", "??=", "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "**", ..."{}()[];,<>+-*/%&|^!~?:=.`"];
const NOT_HERE: Record<string, string> = {
  class: "classes aren't supported: use objects and functions", this: "'this' isn't supported: use variables", try: "try/catch isn't supported", throw: "throw isn't supported",
  async: "async isn't supported: use setTimeout or a callback", await: "await isn't supported: use a callback", import: "import isn't supported: everything is built in", export: "export isn't needed: declare the function by itself",
  yield: "generators aren't supported", delete: "delete isn't supported: set the field to null", instanceof: "instanceof isn't supported: use typeof or Array.isArray", in: "'in' isn't supported: compare the field with null", var: "",
};
const WORDS = new Set([...Object.keys(NOT_HERE), "let", "const", "function", "return", "if", "else", "for", "while", "do", "switch", "case", "default", "break", "continue", "true", "false", "null", "undefined", "typeof", "new", "void"]);
const POWER: Record<string, number> = { "??": 1, "||": 2, "&&": 3, "|": 4, "^": 5, "&": 6, "==": 7, "!=": 7, "===": 7, "!==": 7, "<": 8, ">": 8, "<=": 8, ">=": 8, "<<": 9, ">>": 9, ">>>": 9, "+": 10, "-": 10, "*": 11, "/": 11, "%": 11, "**": 12 };
const ASSIGN = new Set(["=", "+=", "-=", "*=", "/=", "%=", "**=", "&=", "|=", "^=", "<<=", ">>=", ">>>=", "&&=", "||=", "??="]);
const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", 0: "\0" };

class Parser {
  private at = 0;
  private line = 1;
  private token!: Token;

  constructor(private source: string) { this.next(); }

  program(): Stmt[] {
    const out: Stmt[] = [];
    while (this.token.type !== "end") out.push(...this.statement());
    return out;
  }

  private fail(message: string, line = this.token.line): never { throw new ScriptError(message, line); }

  private next(): Token {
    const was = this.token, { source } = this;
    let newLine = false;
    for (;;) {
      const c = source[this.at];
      if (c === "\n") { this.line++; newLine = true; this.at++; }
      else if (c !== undefined && /\s/.test(c)) this.at++;
      else if (source.startsWith("//", this.at)) while (this.at < source.length && source[this.at] !== "\n") this.at++;
      else if (source.startsWith("/*", this.at)) {
        const end = source.indexOf("*/", this.at + 2);
        if (end < 0) this.fail("this comment never ends", this.line);
        const lines = source.slice(this.at, end).split("\n").length - 1;
        this.line += lines;
        newLine ||= lines > 0;
        this.at = end + 2;
      } else break;
    }
    const start = this.at, { line } = this, rest = source.slice(start, start + 200);
    const make = (type: Token["type"], text: string, value?: number): Token => ({ type, text, value, line, newLine, start, end: this.at });
    const word = /^[A-Za-z_$][\w$]*/.exec(rest)?.[0], number = /^(0[xX][\da-fA-F_]+|0[bB][01_]+|(\d[\d_]*)?\.?\d[\d_]*(\.(?!\w))?([eE][+-]?\d+)?)/.exec(rest)?.[0];
    if (start >= source.length) this.token = make("end", "the end of the program");
    else if (word) { this.at += word.length; this.token = make("name", word); }
    else if (number) { this.at += number.length; this.token = make("number", number, Number(number.replaceAll("_", ""))); }
    else if (source[start] === '"' || source[start] === "'") { this.at++; this.token = make("string", this.text(source[start]!)); }
    else {
      const mark = MARKS.find((m) => rest.startsWith(m));
      if (!mark) this.fail(`unexpected character ${source[start]}`, line);
      this.at += mark.length;
      this.token = make("mark", mark);
    }
    return was;
  }

  private text(end: string): string {
    const { source, line } = this;
    let out = "";
    for (;;) {
      const c = source[this.at++];
      if (c === undefined || (c === "\n" && end !== "`")) this.fail("this text never ends: a quote is missing", line);
      if (c === end) return out;
      if (end === "`" && c === "$" && source[this.at] === "{") { this.at--; return out; }
      if (c === "\n") this.line++;
      if (c !== "\\") { out += c; continue; }
      const e = source[this.at++] ?? "";
      const code = /^(?:x([\da-f]{2})|u([\da-f]{4})|u\{([\da-f]{1,6})\})/i.exec(source.slice(this.at - 1, this.at + 9));
      if (code) { out += String.fromCodePoint(parseInt(code[1] ?? code[2] ?? code[3]!, 16)); this.at += code[0].length - 1; }
      else if (e === "\n") this.line++;
      else out += ESCAPES[e] ?? e;
    }
  }

  private is(...texts: string[]) { return (this.token.type === "mark" || this.token.type === "name") && texts.includes(this.token.text); }
  private accept(text: string): boolean { return this.is(text) && !!this.next(); }
  private expect(text: string, why = "") {
    if (!this.accept(text)) this.fail(`expected ${text}${why && ` ${why}`}, and found ${this.shown()}`);
  }
  private shown() { return this.token.type === "string" ? `"${this.token.text}"` : this.token.text; }

  private endStatement() {
    if (this.accept(";") || this.is("}") || this.token.type === "end" || this.token.newLine) return;
    this.fail(`unexpected ${this.shown()}`);
  }

  private name(what: string): string {
    const { text, type } = this.token;
    if (type !== "name" || WORDS.has(text)) this.fail(`expected ${what}, and found ${this.shown()}`);
    this.next();
    return text;
  }

  private block(): Stmt[] {
    this.expect("{");
    const out: Stmt[] = [];
    while (!this.is("}")) {
      if (this.token.type === "end") this.fail("a } is missing");
      out.push(...this.statement());
    }
    this.next();
    return out;
  }

  private one(): Stmt {
    const { line } = this.token, body = this.statement();
    return body.length === 1 && body[0]!.kind !== "declare" ? body[0]! : { kind: "block", body, line };
  }

  private statement(): Stmt[] {
    const { line, text, type } = this.token;
    if (this.accept(";")) return [];
    if (this.is("{")) return [{ kind: "block", body: this.block(), line }];
    if (type === "name") {
      switch (text) {
        case "let": case "const": case "var": {
          const made = this.declaration();
          this.endStatement();
          return [made];
        }
        case "function": this.next(); return [{ kind: "function", fn: this.functionRest(this.name("the function's name"), line), line }];
        case "if": {
          this.next();
          const test = this.inParens(), yes = this.one();
          return [{ kind: "if", test, yes, ...(this.accept("else") && { no: this.one() }), line }];
        }
        case "for": return [this.forLoop()];
        case "while": { this.next(); const test = this.inParens(); return [{ kind: "while", test, body: this.one(), after: false, line }]; }
        case "do": {
          this.next();
          const body = this.one();
          this.expect("while");
          const test = this.inParens();
          this.accept(";");
          return [{ kind: "while", test, body, after: true, line }];
        }
        case "switch": return [this.switchRest()];
        case "return": {
          this.next();
          const value = this.is(";", "}") || this.token.type === "end" || this.token.newLine ? undefined : this.expression();
          this.endStatement();
          return [{ kind: "return", value, line }];
        }
        case "break": case "continue": this.next(); this.endStatement(); return [{ kind: text, line }];
      }
    }
    const value = this.expression();
    this.endStatement();
    return [{ kind: "do", value, line }];
  }

  private inParens(): Expr {
    this.expect("(");
    const value = this.expression();
    this.expect(")");
    return value;
  }

  private declaration(): Stmt {
    const { line } = this.token, constant = this.next().text === "const";
    const items: { target: Pattern; value?: Expr }[] = [];
    do {
      const target = this.pattern(), value = this.accept("=") ? this.expression() : undefined;
      if (!value && (constant || target.kind !== "name") && !this.is("of", "in")) this.fail(constant ? "a const needs a value" : "this needs a value to take apart");
      items.push({ target, value });
    } while (this.accept(","));
    return { kind: "declare", constant, items, line };
  }

  private pattern(): Pattern {
    const { line } = this.token;
    if (this.accept("[")) {
      const items: (Pattern | null)[] = [];
      while (!this.accept("]")) {
        items.push(this.is(",") ? null : this.pattern());
        if (!this.is("]")) this.expect(",");
      }
      return { kind: "list", items, line };
    }
    if (this.accept("{")) {
      const fields: { key: string; target: Pattern }[] = [];
      while (!this.accept("}")) {
        const key = this.name("a field's name");
        fields.push({ key, target: this.accept(":") ? this.pattern() : { kind: "name", name: key, line } });
        if (!this.is("}")) this.expect(",");
      }
      return { kind: "fields", fields, line };
    }
    return { kind: "name", name: this.name("a name"), line };
  }

  private forLoop(): Stmt {
    const { line } = this.token;
    this.next();
    this.expect("(");
    let first: Stmt | undefined;
    if (this.is("let", "const", "var")) {
      const declared = this.declaration();
      if (declared.kind === "declare" && this.is("of", "in")) {
        const keys = this.next().text === "in", list = this.expression();
        this.expect(")");
        return { kind: "each", keys, constant: declared.constant, target: declared.items[0]!.target, list, body: this.one(), line };
      }
      first = declared;
    } else if (!this.is(";")) first = { kind: "do", value: this.expression(), line };
    this.expect(";");
    const test = this.is(";") ? undefined : this.expression();
    this.expect(";");
    const next: Expr[] = [];
    if (!this.is(")")) do next.push(this.expression()); while (this.accept(","));
    this.expect(")");
    return { kind: "for", first, test, next, body: this.one(), line };
  }

  private switchRest(): Stmt {
    const { line } = this.token;
    this.next();
    const value = this.inParens(), cases: { test?: Expr; body: Stmt[] }[] = [];
    this.expect("{");
    while (!this.accept("}")) {
      const test = this.accept("default") ? undefined : (this.expect("case"), this.expression());
      this.expect(":");
      const body: Stmt[] = [];
      while (!this.is("case", "default", "}")) {
        if (this.token.type === "end") this.fail("a } is missing");
        body.push(...this.statement());
      }
      cases.push({ test, body });
    }
    return { kind: "switch", value, cases, line };
  }

  private params(): Fn["params"] {
    const out: Fn["params"] = [];
    while (!this.accept(")")) {
      const target = this.pattern();
      out.push({ target, ...(this.accept("=") && { otherwise: this.expression() }) });
      if (!this.is(")")) this.expect(",");
    }
    return out;
  }

  private functionRest(name: string, line: number): Fn {
    this.expect("(");
    return { name, params: this.params(), body: this.block(), line };
  }

  private arrow(): Expr | null {
    const { at, line, token } = this;
    try {
      const params: Fn["params"] = this.accept("(") ? this.params() : [{ target: this.pattern() }];
      if (this.is("=>") && !this.token.newLine) {
        this.next();
        const body: Stmt[] = this.is("{") ? this.block() : [{ kind: "return", value: this.expression(), line: this.token.line }];
        return { kind: "function", fn: { name: "", params, body, line: token.line }, line: token.line };
      }
    } catch (e) {
      if (!(e instanceof ScriptError) || this.source.slice(at, this.at).includes("=>")) throw e;
    }
    Object.assign(this, { at, line, token });
    return null;
  }

  expression(): Expr {
    const { line } = this.token;
    if (this.is("(") || (this.token.type === "name" && !WORDS.has(this.token.text))) {
      const fn = this.arrow();
      if (fn) return fn;
    }
    const left = this.binary(0);
    if (this.accept("?")) {
      const yes = this.expression();
      this.expect(":", "between the two choices of a ?");
      return { kind: "choose", test: left, yes, no: this.expression(), line };
    }
    if (this.token.type === "mark" && ASSIGN.has(this.token.text)) {
      const op = this.next().text;
      if (!["name", "field", "index"].includes(left.kind) && !(left.kind === "array" && op === "=")) this.fail("only a variable, a field or a list item can be assigned to", line);
      return { kind: "assign", op: op.slice(0, -1), target: left, value: this.expression(), line };
    }
    return left;
  }

  private binary(least: number): Expr {
    let left = this.unary();
    for (;;) {
      const { text, line, type } = this.token, power = type === "mark" ? POWER[text] : undefined;
      if (type === "name" && (text === "in" || text === "instanceof")) this.fail(NOT_HERE[text]!);
      if (power === undefined || power <= least) return left;
      this.next();
      const right = this.binary(text === "**" ? power - 1 : power);
      const op = text === "===" ? "==" : text === "!==" ? "!=" : text;
      left = op === "&&" || op === "||" || op === "??" ? { kind: "logical", op, left, right, line } : { kind: "binary", op, left, right, line };
    }
  }

  private unary(): Expr {
    const { line, text } = this.token;
    if (this.is("-", "+", "!", "~", "typeof")) {
      this.next();
      const value = this.unary();
      return text === "-" && value.kind === "number" ? { ...value, value: -value.value } : { kind: "unary", op: text as "-", value, line };
    }
    if (this.is("++", "--")) {
      this.next();
      return { kind: "step", by: text === "++" ? 1 : -1, before: true, target: this.unary(), line };
    }
    const value = this.postfix();
    if (this.is("++", "--") && !this.token.newLine) return { kind: "step", by: this.next().text === "++" ? 1 : -1, before: false, target: value, line };
    return value;
  }

  private callOf(callee: Expr, optional: boolean, line: number): Expr {
    const items: { value: Expr; spread: boolean }[] = [];
    while (!this.accept(")")) {
      const spread = this.accept("...");
      items.push({ value: this.expression(), spread });
      if (!this.is(")")) this.expect(",");
    }
    const args = items.map((i) => i.value);
    if (!items.some((i) => i.spread)) return { kind: "call", callee, args, optional, line };
    const whole = callee.kind === "field" ? { max: "most", min: "least", push: "pushAll" }[callee.key] : undefined;
    if (callee.kind !== "field" || !whole) this.fail("... in a call only works for Math.max(), Math.min() and push(): pass the list itself");
    return { kind: "call", callee: { ...callee, key: whole }, args: [{ kind: "array", items, line }], optional, line };
  }

  private postfix(): Expr {
    let value = this.primary();
    for (;;) {
      const { line } = this.token;
      if (this.accept(".") || this.is("?.")) {
        const optional = this.accept("?.");
        if (optional && this.accept("(")) { value = this.callOf(value, optional, line); continue; }
        if (this.token.type !== "name") this.fail(`expected a field's name, and found ${this.shown()}`);
        value = { kind: "field", object: value, key: this.next().text, optional, line };
      } else if (this.accept("[")) {
        value = { kind: "index", object: value, index: this.expression(), line };
        this.expect("]");
      } else if (this.accept("(")) value = this.callOf(value, false, line);
      else return value;
    }
  }

  private template(line: number): Expr {
    const texts: string[] = [], values: Expr[] = [];
    for (;;) {
      texts.push(this.text("`"));
      if (this.source[this.at] !== "$") break;
      this.at += 2;
      this.next();
      values.push(this.expression());
      if (!this.is("}")) this.fail("a } is missing in this template text");
      this.at = this.token.start + 1;
    }
    this.next();
    return { kind: "template", texts, values, line };
  }

  private primary(): Expr {
    const { line, type, text, value } = this.token;
    if (type === "number") { this.next(); return { kind: "number", value: value!, line }; }
    if (type === "string") { const { start, end } = this.next(); return { kind: "string", value: text, line, from: start, to: end }; }
    if (text === "`") { this.at = this.token.start + 1; this.line = line; return this.template(line); }
    if (this.accept("(")) {
      const inner = this.expression();
      this.expect(")");
      return inner.kind === "call" || inner.kind === "field" || inner.kind === "index" ? { ...inner, grouped: true } : inner;
    }
    if (this.accept("[")) {
      const items: { value: Expr; spread: boolean }[] = [];
      while (!this.accept("]")) {
        const spread = this.accept("...");
        items.push({ value: this.expression(), spread });
        if (!this.is("]")) this.expect(",");
      }
      return { kind: "array", items, line };
    }
    if (this.is("{")) { const { end } = this.next(); return this.object(line, end); }
    if (type === "name") {
      if (text === "true" || text === "false") { this.next(); return { kind: "literal", value: text === "true", line }; }
      if (text === "null" || text === "undefined") { this.next(); return { kind: "literal", value: null, line }; }
      if (text === "function") { this.next(); return { kind: "function", fn: this.functionRest(this.token.type === "name" ? this.next().text : "", line), line }; }
      if (text === "new") {
        this.next();
        if (!this.is("Array")) this.fail("new works only for new Array(length)");
        return this.postfix();
      }
      if (NOT_HERE[text]) this.fail(NOT_HERE[text]);
      if (WORDS.has(text)) this.fail(`unexpected ${text}`);
      this.next();
      return { kind: "name", name: text, line };
    }
    if (text === "/") this.fail("regular expressions aren't supported: use indexOf, split or includes");
    return this.fail(type === "end" ? "the program stops in the middle of something: a bracket may be missing" : `unexpected ${this.shown()}`);
  }

  private object(line: number, from: number): Expr {
    const fields: { key: string; value: Expr }[] = [];
    while (!this.accept("}")) {
      const { type, text, line: at } = this.token;
      if (text === "..." || text === "[") this.fail(`${text} isn't supported in an object: set the field afterwards`);
      if (type !== "name" && type !== "string" && type !== "number") this.fail(`expected a field's name, and found ${this.shown()}`);
      this.next();
      const key = type === "number" ? String(Number(text)) : text;
      if (this.is("(")) fields.push({ key, value: { kind: "function", fn: this.functionRest(key, at), line: at } });
      else fields.push({ key, value: this.accept(":") ? this.expression() : { kind: "name", name: key, line: at } });
      if (!this.is("}")) this.expect(",");
    }
    return { kind: "object", fields, line, from };
  }
}

export const parse = (source: string): Stmt[] => new Parser(source).program();
