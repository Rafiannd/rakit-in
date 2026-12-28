import katex from "katex";

export type TutorSegment =
  | { type: "text"; content: string }
  | { type: "math-block"; content: string }
  | { type: "math-inline"; content: string };

/**
 * Splits tutor text into plain text, block math ($$...$$ or \[...\]),
 * and inline math ($...$ or \(...\)) segments without mangling currency like $100.
 */
export function parseTutorMathSegments(text: string): TutorSegment[] {
  const segments: TutorSegment[] = [];
  const mathRegex =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = mathRegex.exec(text)) !== null) {
    const start = match.index;
    const end = mathRegex.lastIndex;

    // Avoid treating currency like "$50" followed by another "$20" as math unless math symbols exist
    const inlineCandidate = match[4];
    if (
      inlineCandidate !== undefined &&
      /^\d/.test(inlineCandidate) &&
      !/[\\=+\-*/^_{}]/.test(inlineCandidate)
    ) {
      continue;
    }

    if (start > lastIndex) {
      segments.push({ type: "text", content: text.slice(lastIndex, start) });
    }

    if (match[1] !== undefined || match[2] !== undefined) {
      segments.push({
        type: "math-block",
        content: (match[1] ?? match[2] ?? "").trim(),
      });
    } else {
      segments.push({
        type: "math-inline",
        content: (match[3] ?? match[4] ?? "").trim(),
      });
    }

    lastIndex = end;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", content: text.slice(lastIndex) });
  }

  return segments;
}

export type TutorInlineNode =
  | { type: "text"; content: string }
  | { type: "code"; content: string }
  | { type: "math-inline"; content: string }
  | { type: "strong"; children: TutorInlineNode[] }
  | { type: "em"; children: TutorInlineNode[] };

export interface TutorRichLine {
  quoted: boolean;
  bullet: boolean;
  heading: boolean;
  nodes: TutorInlineNode[];
}

export type TutorBlockNode =
  | { type: "math-block"; content: string }
  | { type: "text-block"; lines: TutorInlineNode[][]; richLines: TutorRichLine[] };

function matchInlineMathAt(
  input: string,
  pos: number
): { content: string; end: number } | null {
  if (input.startsWith("\\(", pos)) {
    const close = input.indexOf("\\)", pos + 2);
    if (close !== -1) {
      return { content: input.slice(pos + 2, close).trim(), end: close + 2 };
    }
    return null;
  }

  if (input[pos] !== "$" || input[pos + 1] === "$") return null;
  // Opening $ must not be followed by whitespace
  if (pos + 1 >= input.length || /\s/.test(input[pos + 1])) return null;

  let cur = pos + 1;
  while (cur < input.length) {
    if (input[cur] === "\n") return null;
    if (input[cur] === "\\") {
      cur += 2;
      continue;
    }
    if (input[cur] === "$") {
      // Closing $ must not be preceded by whitespace
      if (/\s/.test(input[cur - 1])) return null;
      const candidate = input.slice(pos + 1, cur);
      // Avoid treating currency like "$50" followed by "$20" as math unless math symbols exist
      if (/^\d/.test(candidate) && !/[\\=+\-*/^_{}]/.test(candidate)) {
        return null;
      }
      return { content: candidate.trim(), end: cur + 1 };
    }
    cur += 1;
  }
  return null;
}

function matchCodeSpanAt(
  input: string,
  pos: number
): { content: string; end: number } | null {
  if (input[pos] !== "`") return null;
  const close = input.indexOf("`", pos + 1);
  if (close === -1 || close === pos + 1) return null;
  return { content: input.slice(pos + 1, close), end: close + 1 };
}

function findClosingDelimiter(
  input: string,
  start: number,
  delim: "**" | "*"
): number {
  let i = start;
  while (i < input.length) {
    // Skip inline code spans so delimiters inside code never prematurely close formatting
    const code = matchCodeSpanAt(input, i);
    if (code) {
      i = code.end;
      continue;
    }
    // Skip inline math spans so * or ** inside LaTeX never prematurely close formatting
    const math = matchInlineMathAt(input, i);
    if (math) {
      i = math.end;
      continue;
    }
    if (delim === "**") {
      if (input.startsWith("**", i) && i > start && !/\s/.test(input[i - 1])) {
        return i;
      }
    } else {
      // When searching for closing single *, skip nested **...** pairs cleanly
      if (input.startsWith("**", i)) {
        if (i + 2 < input.length && !/\s/.test(input[i + 2])) {
          const innerClose = findClosingDelimiter(input, i + 2, "**");
          if (innerClose !== -1) {
            i = innerClose + 2;
            continue;
          }
        }
        i += 2;
        continue;
      }
      if (input[i] === "*" && i > start && !/\s/.test(input[i - 1])) {
        return i;
      }
    }
    i += 1;
  }
  return -1;
}

/**
 * Recursively parses a single line containing mixed Markdown (**bold**, *italic*, `code`)
 * and inline KaTeX math ($...$ or \(...\)) without breaking formatting across math spans.
 */
export function parseTutorInlineNodes(line: string, depth = 0): TutorInlineNode[] {
  if (depth > 6) {
    return line ? [{ type: "text", content: line }] : [];
  }

  const nodes: TutorInlineNode[] = [];
  let textBuf = "";
  const flushText = () => {
    if (textBuf.length > 0) {
      nodes.push({ type: "text", content: textBuf });
      textBuf = "";
    }
  };

  let i = 0;
  while (i < line.length) {
    const code = matchCodeSpanAt(line, i);
    if (code) {
      flushText();
      nodes.push({ type: "code", content: code.content });
      i = code.end;
      continue;
    }

    const math = matchInlineMathAt(line, i);
    if (math) {
      flushText();
      nodes.push({ type: "math-inline", content: math.content });
      i = math.end;
      continue;
    }

    if (
      line.startsWith("**", i) &&
      i + 2 < line.length &&
      !/\s/.test(line[i + 2])
    ) {
      const close = findClosingDelimiter(line, i + 2, "**");
      if (close !== -1) {
        flushText();
        nodes.push({
          type: "strong",
          children: parseTutorInlineNodes(line.slice(i + 2, close), depth + 1),
        });
        i = close + 2;
        continue;
      }
    }

    if (
      line[i] === "*" &&
      !line.startsWith("**", i) &&
      i + 1 < line.length &&
      !/\s/.test(line[i + 1])
    ) {
      const close = findClosingDelimiter(line, i + 1, "*");
      if (close !== -1) {
        flushText();
        nodes.push({
          type: "em",
          children: parseTutorInlineNodes(line.slice(i + 1, close), depth + 1),
        });
        i = close + 1;
        continue;
      }
    }

    textBuf += line[i];
    i += 1;
  }

  flushText();
  return nodes;
}

function parseRichLine(rawLine: string): TutorRichLine {
  let s = rawLine;
  let quoted = false;
  let bullet = false;
  let heading = false;

  // Strip one or more Markdown blockquote markers ("> ")
  while (/^\s*>\s?/.test(s)) {
    quoted = true;
    s = s.replace(/^\s*>\s?/, "");
  }

  // Strip Markdown headings ("### ")
  if (/^\s*#{1,4}\s+/.test(s)) {
    heading = true;
    s = s.replace(/^\s*#{1,4}\s+/, "");
  } else if (/^\s*[*+-]\s+/.test(s)) {
    // Strip Markdown unordered bullet markers ("* ", "- ", "+ ")
    bullet = true;
    s = s.replace(/^\s*[*+-]\s+/, "");
  }

  return {
    quoted,
    bullet,
    heading,
    nodes: parseTutorInlineNodes(s),
  };
}

/**
 * Splits tutor text into block math ($$...$$ or \[...\]) and rich text blocks
 * whose lines support nested Markdown + inline KaTeX math.
 */
export function parseTutorRichBlocks(text: string): TutorBlockNode[] {
  const blocks: TutorBlockNode[] = [];
  const blockMathRegex = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushTextBlock = (raw: string) => {
    if (!raw) return;
    const richLines = raw.split("\n").map((ln) => parseRichLine(ln));
    blocks.push({
      type: "text-block",
      lines: richLines.map((rl) => rl.nodes),
      richLines,
    });
  };

  while ((match = blockMathRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      pushTextBlock(text.slice(lastIndex, match.index));
    }
    blocks.push({
      type: "math-block",
      content: (match[1] ?? match[2] ?? "").trim(),
    });
    lastIndex = blockMathRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    pushTextBlock(text.slice(lastIndex));
  }

  return blocks;
}

/**
 * Renders a LaTeX expression to safe KaTeX HTML (trust: false prevents unsafe HTML/JS).
 */
export function renderLatexToHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return expr;
  }
}
