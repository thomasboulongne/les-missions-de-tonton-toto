/**
 * Colours for the Python the editor shows, the way code editors colour it:
 * one list of pieces per line, each with its kind.
 */

export type TokenKind = "comment" | "string" | "keyword" | "number" | "decorator" | "plain";

export interface Token {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set(
  (
    "and as break continue def elif else False for from global if import in " +
    "is None not or pass return True while"
  ).split(" "),
);

const PIECE =
  /(#.*)|("(?:[^"\\]|\\.)*"?)|(@[A-Za-z_][\w.]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)|([^#"@\w]+|.)/g;

function lineTokens(line: string): Token[] {
  const tokens: Token[] = [];
  const push = (kind: TokenKind, text: string) => {
    const last = tokens[tokens.length - 1];
    if (last?.kind === kind) last.text += text;
    else tokens.push({ kind, text });
  };
  for (const [, comment, string, decorator, number, word, other] of line.matchAll(PIECE)) {
    if (comment !== undefined) push("comment", comment);
    else if (string !== undefined) push("string", string);
    else if (decorator !== undefined) push("decorator", decorator);
    else if (number !== undefined) push("number", number);
    else if (word !== undefined) push(KEYWORDS.has(word) ? "keyword" : "plain", word);
    else push("plain", other);
  }
  return tokens;
}

/** The code's lines, each cut into coloured pieces. */
export function highlightPython(code: string): Token[][] {
  return code.replace(/\n$/, "").split("\n").map(lineTokens);
}
