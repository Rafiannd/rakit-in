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
