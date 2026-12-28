"use client";

import React, { useEffect, useRef } from "react";
import {
  autocompletion,
  completionKeymap,
  type Completion,
  type CompletionContext,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { cpp } from "@codemirror/lang-cpp";
import {
  bracketMatching,
  defaultHighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import {
  Compartment,
  EditorState,
  StateEffect,
  StateField,
} from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";

const ARDUINO_ESP32_COMPLETIONS: Completion[] = [
  { label: "setup", type: "function", detail: "void setup() { ... }", apply: "void setup() {\n  \n}" },
  { label: "loop", type: "function", detail: "void loop() { ... }", apply: "void loop() {\n  \n}" },
  { label: "pinMode", type: "function", detail: "(pin, INPUT | OUTPUT | INPUT_PULLUP)", apply: "pinMode(, OUTPUT);" },
  { label: "digitalWrite", type: "function", detail: "(pin, HIGH | LOW)", apply: "digitalWrite(, HIGH);" },
  { label: "digitalRead", type: "function", detail: "(pin) -> HIGH | LOW", apply: "digitalRead()" },
  { label: "analogRead", type: "function", detail: "(pin) -> 0..1023 / 0..4095", apply: "analogRead()" },
  { label: "analogWrite", type: "function", detail: "(pin, 0..255)", apply: "analogWrite(, 128);" },
  { label: "tone", type: "function", detail: "(pin, freqHz, durationMs?) — bunyikan buzzer", apply: "tone(, 1000);" },
  { label: "noTone", type: "function", detail: "(pin) — matikan buzzer", apply: "noTone();" },
  { label: "delay", type: "function", detail: "(ms) — jeda non-blocking", apply: "delay(500);" },
  { label: "delayMicroseconds", type: "function", detail: "(us)", apply: "delayMicroseconds(100);" },
  { label: "millis", type: "function", detail: "() -> ms sejak mulai" },
  { label: "map", type: "function", detail: "(val, inMin, inMax, outMin, outMax)" },
  { label: "constrain", type: "function", detail: "(val, min, max)" },
  { label: "Serial.begin", type: "method", detail: "(9600 | 115200)", apply: "Serial.begin(9600);" },
  { label: "Serial.print", type: "method", detail: "(nilai)", apply: "Serial.print();" },
  { label: "Serial.println", type: "method", detail: "(nilai)", apply: "Serial.println();" },
  { label: "Serial.available", type: "method", detail: "() -> jumlah byte masuk", apply: "Serial.available()" },
  { label: "Serial.read", type: "method", detail: "() -> karakter berikutnya", apply: "Serial.read()" },
  { label: "Serial.readString", type: "method", detail: "() -> string input", apply: "Serial.readString()" },
  { label: "ledcAttach", type: "function", detail: "ESP32 PWM: (pin, freq, resBits)", apply: "ledcAttach(18, 5000, 8);" },
  { label: "ledcSetup", type: "function", detail: "ESP32 PWM: (channel, freq, resBits)", apply: "ledcSetup(0, 5000, 8);" },
  { label: "ledcAttachPin", type: "function", detail: "ESP32 PWM: (pin, channel)", apply: "ledcAttachPin(18, 0);" },
  { label: "ledcWrite", type: "function", detail: "ESP32 PWM: (pinOrChannel, duty)", apply: "ledcWrite(18, 128);" },
  { label: "WiFi.begin", type: "method", detail: 'ESP32: (ssid, password)', apply: 'WiFi.begin("RakitIn-Lab", "12345678");' },
  { label: "WiFi.status", type: "method", detail: "() -> WL_CONNECTED", apply: "WiFi.status()" },
  { label: "WiFi.localIP", type: "method", detail: "() -> alamat IP lokal", apply: "WiFi.localIP()" },
  { label: "Servo", type: "class", detail: "Objek kontrol motor servo SG90" },
  { label: "HIGH", type: "constant", detail: "Logika Tinggi (5V / 3.3V)" },
  { label: "LOW", type: "constant", detail: "Logika Rendah (0V / GND)" },
  { label: "INPUT", type: "constant", detail: "Mode pin input impedansi tinggi" },
  { label: "OUTPUT", type: "constant", detail: "Mode pin output digital" },
  { label: "INPUT_PULLUP", type: "constant", detail: "Mode input + resistor pull-up internal" },
  { label: "LED_BUILTIN", type: "constant", detail: "LED bawaan board (D13 / GPIO2)" },
  { label: "WL_CONNECTED", type: "constant", detail: "Status WiFi terhubung (ESP32)" },
  { label: "A0", type: "constant", detail: "Pin Analog A0 (Arduino)" },
  { label: "A1", type: "constant", detail: "Pin Analog A1 (Arduino)" },
  { label: "A2", type: "constant", detail: "Pin Analog A2 (Arduino)" },
  { label: "A3", type: "constant", detail: "Pin Analog A3 (Arduino)" },
];

function arduinoEsp32CompletionSource(context: CompletionContext) {
  const word = context.matchBefore(/[A-Za-z_][A-Za-z0-9_.]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;
  return {
    from: word.from,
    options: ARDUINO_ESP32_COMPLETIONS,
    validFor: /^[A-Za-z0-9_.]*$/,
  };
}

const setErrorLineEffect = StateEffect.define<number | null>();
const errorLineDecoration = Decoration.line({ class: "cm-rakitin-error-line" });

const errorLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let next = decorations.map(tr.changes);
    for (const eff of tr.effects) {
      if (eff.is(setErrorLineEffect)) {
        if (eff.value === null || eff.value < 1 || eff.value > tr.state.doc.lines) {
          next = Decoration.none;
        } else {
          const line = tr.state.doc.line(eff.value);
          next = Decoration.set([errorLineDecoration.range(line.from)]);
        }
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

function buildEditorTheme(isDark: boolean) {
  return EditorView.theme(
    {
      "&": {
        height: "100%",
        fontSize: "12.5px",
        backgroundColor: isDark ? "#131519" : "#FFFFFF",
        color: isDark ? "#E8EAED" : "#202124",
      },
      ".cm-scroller": {
        overflow: "auto",
        fontFamily:
          'var(--font-jetbrains-mono), "JetBrains Mono", ui-monospace, monospace',
        lineHeight: "1.55",
      },
      ".cm-content": {
        padding: "10px 0",
      },
      ".cm-gutters": {
        backgroundColor: isDark ? "#181B20" : "#F8FAFD",
        color: isDark ? "#6B7280" : "#80868B",
        borderRight: isDark ? "1px solid #2A2E37" : "1px solid #E5E7EB",
        paddingRight: "4px",
      },
      ".cm-activeLineGutter": {
        backgroundColor: isDark ? "#232833" : "#E8F0FE",
        color: isDark ? "#8AB4F8" : "#1A73E8",
      },
      ".cm-activeLine": {
        backgroundColor: isDark ? "rgba(138, 180, 248, 0.06)" : "rgba(26, 115, 232, 0.05)",
      },
      ".cm-rakitin-error-line": {
        backgroundColor: isDark
          ? "rgba(234, 67, 53, 0.22) !important"
          : "rgba(234, 67, 53, 0.14) !important",
        borderLeft: "3px solid #EA4335",
      },
      "&.cm-focused": {
        outline: "none",
      },
    },
    { dark: isDark }
  );
}

export interface McuCodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  isDark: boolean;
  errorLine: number | null;
  focusLineRequest: { line: number; seq: number } | null;
  insertSnippetRequest?: { code: string; seq: number } | null;
  readOnly?: boolean;
}

export function McuCodeEditor({
  value,
  onChange,
  isDark,
  errorLine,
  focusLineRequest,
  insertSnippetRequest = null,
  readOnly = false,
}: McuCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompRef = useRef(new Compartment());
  const readOnlyCompRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!hostRef.current) return;

    const extensions = [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      history(),
      indentOnInput(),
      bracketMatching(),
      cpp(),
      autocompletion({
        override: [arduinoEsp32CompletionSource],
        activateOnTyping: true,
      }),
      errorLineField,
      keymap.of([...completionKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
      themeCompRef.current.of([
        isDark ? oneDark : syntaxHighlighting(defaultHighlightStyle),
        buildEditorTheme(isDark),
      ]),
      readOnlyCompRef.current.of(EditorState.readOnly.of(readOnly)),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChangeRef.current(update.state.doc.toString());
        }
      }),
    ];

    const state = EditorState.create({
      doc: value,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Mount once; updates sync via compartments and doc dispatch below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external value changes (template switch, board switch, reset)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  // Sync dark/light theme dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompRef.current.reconfigure([
        isDark ? oneDark : syntaxHighlighting(defaultHighlightStyle),
        buildEditorTheme(isDark),
      ]),
    });
  }, [isDark]);

  // Sync readOnly state (lock editor cleanly while sketch runs)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompRef.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  // Highlight active error line
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setErrorLineEffect.of(errorLine),
    });
  }, [errorLine]);

  // Jump & focus line when user clicks an error in Console
  useEffect(() => {
    if (!focusLineRequest) return;
    const view = viewRef.current;
    if (!view) return;
    const safeLine = Math.max(
      1,
      Math.min(view.state.doc.lines, focusLineRequest.line)
    );
    const lineInfo = view.state.doc.line(safeLine);
    view.dispatch({
      selection: { anchor: lineInfo.from },
      effects: [
        EditorView.scrollIntoView(lineInfo.from, { y: "center" }),
        setErrorLineEffect.of(safeLine),
      ],
    });
    view.focus();
  }, [focusLineRequest]);

  // Insert snippet at cursor with auto-indentation & native Undo (Ctrl+Z) history
  useEffect(() => {
    if (!insertSnippetRequest) return;
    const view = viewRef.current;
    if (!view || view.state.readOnly) return;

    const sel = view.state.selection.main;
    const line = view.state.doc.lineAt(sel.from);
    const beforeCursor = line.text.slice(0, sel.from - line.from);
    const lineIndent = line.text.match(/^[\t ]*/)?.[0] ?? "";

    let targetIndent = lineIndent;
    if (line.text.trim().length === 0 && lineIndent.length === 0 && line.number > 1) {
      const prevLine = view.state.doc.line(line.number - 1).text;
      const prevIndent = prevLine.match(/^[\t ]*/)?.[0] ?? "";
      targetIndent = prevLine.trimEnd().endsWith("{")
        ? `${prevIndent}  `
        : prevIndent;
    }

    const rawLines = insertSnippetRequest.code.split("\n");
    let insertText: string;

    if (sel.from !== sel.to) {
      insertText = rawLines
        .map((ln, idx) => (idx === 0 ? ln : `${targetIndent}${ln}`))
        .join("\n");
    } else if (beforeCursor.trim().length === 0) {
      const firstPrefix = beforeCursor.length === 0 ? targetIndent : "";
      const contIndent = beforeCursor.length > 0 ? beforeCursor : targetIndent;
      insertText = rawLines
        .map((ln, idx) => (idx === 0 ? `${firstPrefix}${ln}` : `${contIndent}${ln}`))
        .join("\n");
    } else if (sel.from === line.to) {
      const nextIndent = beforeCursor.trimEnd().endsWith("{")
        ? `${lineIndent}  `
        : lineIndent;
      insertText = `\n${rawLines.map((ln) => `${nextIndent}${ln}`).join("\n")}`;
    } else {
      insertText = rawLines
        .map((ln, idx) => (idx === 0 ? ln : `${lineIndent}${ln}`))
        .join("\n");
    }

    const cursorPos = sel.from + insertText.length;
    view.dispatch({
      changes: { from: sel.from, to: sel.to, insert: insertText },
      selection: { anchor: cursorPos },
      scrollIntoView: true,
      userEvent: "input.paste",
    });
    view.focus();
  }, [insertSnippetRequest]);

  return (
    <div
      ref={hostRef}
      data-mcu-code-editor="codemirror"
      className="h-full w-full overflow-hidden"
    />
  );
}
