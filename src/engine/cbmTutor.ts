import type {
  CircuitProject,
  SafetyDiagnostic,
  SimulationResult,
} from "@/types/circuit";
import type {
  CbmConstraintHit,
  CbmDiagnosis,
  QuestDefinition,
  QuestValidationResult,
} from "@/types/quest";
import {
  evaluateRagGuardrail,
  retrieveRagSnippets,
} from "@/lib/ragKnowledgeBase";

function mapDiagnosticToCbmHit(
  diag: SafetyDiagnostic,
  project: CircuitProject,
  simulation: SimulationResult
): CbmConstraintHit {
  switch (diag.code) {
    case "SHORT_CIRCUIT":
      return {
        id: `cbm-${diag.id}`,
        severity: "error",
        sourceCode: diag.code,
        title: "Kendala C1: Jalur Daya Mengalami Hubung Singkat",
        explanation:
          "Terminal +V dan GND terhubung langsung tanpa beban/resistor sehingga arus melonjak drastis.",
        socraticQuestion:
          "Coba aktifkan mode X-Ray di kanvas — kabel mana yang langsung mempertemukan rel merah (+V) dan rel biru/hitam (GND)?",
        hint: "Periksa apakah ada kaki komponen atau kabel jumper yang menancap pada kolom/rel yang sama antara +V dan GND.",
      };
    case "AVO_PARALLEL_AMMETER":
      return {
        id: `cbm-${diag.id}`,
        severity: "error",
        sourceCode: diag.code,
        title: "Kendala C2: Ammeter Dipasang Paralel ke Sumber",
        explanation:
          "Dalam mode mA DC, Avometer memiliki hambatan dalam sangat kecil (~0.05 Ω). Jika dipasang paralel langsung ke sumber, arus besar mengalir melewati probe.",
        socraticQuestion:
          "Jika kamu hanya ingin mengukur beda potensial antar dua titik, mode Avometer apa yang seharusnya dipakai: V DC atau mA DC?",
        hint: "Putar dial ke V DC untuk mengukur tegangan paralel, atau putus satu jalur kabel agar mA DC terpasang seri.",
      };
    case "LED_OVERCURRENT": {
      const ledComp = project.components.find((c) => c.id === diag.componentId);
      const ledState = diag.componentId ? simulation.ledStates[diag.componentId] : undefined;
      const currentStr = ledState ? `${ledState.currentMa.toFixed(1)} mA` : "> 25 mA";
      return {
        id: `cbm-${diag.id}`,
        severity: "error",
        sourceCode: diag.code,
        title: `Kendala C3: Arus ${ledComp?.label || "LED"} Melebihi Batas Aman (${currentStr})`,
        explanation:
          "LED standar hanya aman hingga 25 mA. Jika resistor terlalu kecil atau tidak ada resistor seri, arus langsung merusak LED.",
        socraticQuestion:
          "Dengan rumus $R = \\frac{V_{\\text{sumber}} - V_{\\text{LED}}}{I_{\\text{target}}}$, jika $V_{\\text{sumber}} = 5\\,\\text{V}$, $V_{\\text{LED}} \\approx 2\\,\\text{V}$, dan target arus $15\\,\\text{mA} = 0{,}015\\,\\text{A}$, berapa Ohm nilai resistor minimal yang dibutuhkan?",
        hint: "Klik komponen resistor di rangkaianmu lalu ubah nilainya menjadi sekitar 220 Ω – 330 Ω.",
      };
    }
    case "LED_REVERSE_POLARITY":
      return {
        id: `cbm-${diag.id}`,
        severity: "warning",
        sourceCode: diag.code,
        title: "Kendala C4: Polaritas LED Terbalik",
        explanation:
          "Arus hanya bisa mengalir dari Anoda (+) ke Katoda (-). Saat Katoda mendapat tegangan lebih positif, LED memblokir arus.",
        socraticQuestion:
          "Coba telusuri jalur dari kutub positif (+V): kaki LED mana yang terhubung ke sisi positif saat ini, Anoda (A) atau Katoda (K)?",
        hint: "Putar LED 180° atau tukar posisi kabel agar sisi Anoda (+) mengarah ke sumber positif dan Katoda (-) ke GND.",
      };
    case "RESISTOR_OVERHEAT":
      return {
        id: `cbm-${diag.id}`,
        severity: "warning",
        sourceCode: diag.code,
        title: "Kendala C5: Disipasi Daya Resistor Melebihi 0.25 W",
        explanation:
          "Daya panas $P = \\frac{V^2}{R}$ melampaui kapasitas resistor seperempat watt ($250\\,\\text{mW}$).",
        socraticQuestion:
          "Menurut rumus $P = \\frac{V^2}{R}$, apa yang harus dilakukan terhadap nilai $R$ atau tegangan sumber agar panasnya turun?",
        hint: "Naikkan nilai resistansi resistor atau turunkan tegangan DC Supply.",
      };
    case "IC_POWER_MISSING":
    case "IC_VOLTAGE_INVALID":
      return {
        id: `cbm-${diag.id}`,
        severity: "warning",
        sourceCode: diag.code,
        title: "Kendala C6: Catu Daya IC TTL 74LS Belum Valid",
        explanation:
          "Keluarga IC 74LS memerlukan VCC sekitar +5V (4.5V–5.5V) pada Pin 14 dan Ground (0V) pada Pin 7 sebelum gerbang logika bekerja.",
        socraticQuestion:
          "Cek kedua sudut diagonal IC-mu: apakah Pin 14 (kiri atas) sudah tersambung ke +5V dan Pin 7 (kanan bawah) ke GND?",
        hint: "Gunakan mode X-Ray atau ukur tegangan antara Pin 14 dan Pin 7 dengan Avometer mode V DC.",
      };
    case "TTL_PULLDOWN_TOO_HIGH":
      return {
        id: `cbm-${diag.id}`,
        severity: "warning",
        sourceCode: diag.code,
        title: "Kendala C7: Resistor Pull-down TTL Terlalu Besar",
        explanation:
          "Input IC TTL 74LS secara alami mengeluarkan arus ~0.4 mA. Jika pull-down memakai 10 kΩ, tegangan jatuh pada resistor menjadi ~4V sehingga selalu terbaca HIGH.",
        socraticQuestion:
          "Agar tegangan input saat saklar terbuka turun di bawah ambang LOW TTL (< 0.8V), seberapa kecil nilai resistor pull-down yang perlu dipakai?",
        hint: "Ganti resistor pull-down menjadi ≤ 1 kΩ (misalnya 470 Ω atau 1 kΩ).",
      };
    case "SPLIT_RAIL_GAP":
      return {
        id: `cbm-${diag.id}`,
        severity: "info",
        sourceCode: diag.code,
        title: "Kendala C8: Celah Rel Daya Kolom 30 Breadboard 830",
        explanation:
          "Pada Breadboard 830 yang fitur celah relnya aktif, rel daya sisi kiri dan kanan terputus di tengah.",
        socraticQuestion:
          "Apakah komponen di sisi kanan breadboard sudah terhubung ke rel daya sebelah kiri?",
        hint: "Tambahkan kabel jumper penghubung melintasi celah kolom 30 pada rel + dan rel -.",
      };
    case "OSCILLATION":
      return {
        id: `cbm-${diag.id}`,
        severity: "info",
        sourceCode: diag.code,
        title: "Kendala C9: Terdeteksi Loop Umpan Balik Logika",
        explanation:
          "Output gerbang logika terhubung kembali ke inputnya sendiri sehingga status HIGH/LOW terus berbalik.",
        socraticQuestion:
          "Cek kembali jalur output (mis. Pin Y) — apakah secara tidak sengaja masuk ke salah satu pin input gerbang yang sama?",
        hint: "Pisahkan pin output agar hanya menuju beban (LED + resistor) atau tahap logika berikutnya.",
      };
  }
}

export function analyzeCircuitWithCbm(
  project: CircuitProject,
  simulation: SimulationResult,
  activeQuest: QuestDefinition | null,
  validationResult: QuestValidationResult | null
): CbmDiagnosis {
  const hits: CbmConstraintHit[] = [];

  for (const diag of simulation.diagnostics) {
    hits.push(mapDiagnosticToCbmHit(diag, project, simulation));
  }

  // Master power off check
  if (!simulation.activeSupplyOn) {
    hits.push({
      id: "cbm-power-off",
      severity: "info",
      sourceCode: "TOPOLOGY",
      title: "Kendala C10: Catu Daya Utama dalam Keadaan OFF",
      explanation:
        "Tidak ada sumber tegangan aktif yang menyuplai rangkaian saat ini (bagus untuk mengukur hambatan Ω, namun LED dan IC tidak aktif).",
      socraticQuestion:
        "Jika kamu sedang menguji rangkaian agar menyala, apakah tombol 'Daya ON' di bar atas dan saklar pada DC Supply sudah diaktifkan?",
      hint: "Nyalakan tombol Daya ON di header atas atau klik tombol Power pada komponen DC Supply.",
    });
  }

  // Open circuit check on LEDs when supply is ON and no error already explains it
  const leds = project.components.filter((c) => c.type === "led");
  if (
    simulation.activeSupplyOn &&
    leds.length > 0 &&
    hits.length === 0 &&
    Object.values(simulation.ledStates).every((st) => st.currentMa < 0.2)
  ) {
    hits.push({
      id: "cbm-led-open",
      severity: "info",
      sourceCode: "TOPOLOGY",
      title: "Kendala C11: Jalur Arus LED Belum Membentuk Loop Tertutup",
      explanation:
        "Semua komponen aman, namun arus melalui LED masih ~0 mA. Artinya ada jalur yang masih terbuka (saklar terbuka, rel belum tersambung, atau komponen belum terhubung pada baris/kolom breadboard yang sama).",
      socraticQuestion:
        "Coba ikuti alur dari +V DC Supply → rel/komponen → Anoda LED → Katoda LED → GND: di titik mana jalurnya terputus?",
      hint: "Aktifkan X-Ray di kanvas untuk melihat lubang breadboard mana saja yang terhubung secara internal.",
    });
  }

  // Quest testbench failed checks
  if (activeQuest && validationResult && !validationResult.passed) {
    const firstFailed = validationResult.checks.find((c) => !c.passed);
    if (firstFailed && hits.length === 0) {
      hits.push({
        id: `cbm-tb-${firstFailed.id}`,
        severity: "warning",
        sourceCode: "TESTBENCH",
        title: `Target Quest Belum Terpenuhi: ${firstFailed.label}`,
        explanation: firstFailed.detail,
        socraticQuestion:
          "Dari hasil Uji Rangkaian tersebut, bagian mana pada rangkaianmu yang perlu diukur ulang dengan Avometer atau disesuaikan nilainya?",
        hint: firstFailed.detail,
      });
    }
  }

  if (hits.length === 0) {
    return {
      status: project.wires.length === 0 ? "incomplete" : "healthy",
      summary:
        project.wires.length === 0
          ? "Papan kerja masih kosong. Mulai hubungkan +V dan GND ke rel breadboard."
          : "Tidak ada pelanggaran kelistrikan terdeteksi oleh CBM Offline.",
      hits: [],
      nextSocraticPrompt: activeQuest
        ? `Rangkaian aman! Untuk menyelesaikan "${activeQuest.title}", coba klik tombol "Uji Rangkaian" dan lihat apakah seluruh perilaku kelistrikannya sudah lolos.`
        : "Rangkaian aman! Coba ukur tegangan di beberapa node menggunakan Avometer untuk memverifikasi Hukum Ohm.",
    };
  }

  const hasError = hits.some((h) => h.severity === "error");
  return {
    status: hasError ? "needs-attention" : "incomplete",
    summary: `Terdeteksi ${hits.length} kendala dari analisis CBM Offline.`,
    hits,
    nextSocraticPrompt: hits[0].socraticQuestion,
  };
}

export interface OfflineMcuContext {
  board: "arduino-uno" | "esp32-devkit";
  code: string;
  diagnostics?: Array<{
    line: number;
    message: string;
    severity: "error" | "warning" | "info";
  }>;
}

export function answerQuestionOffline(
  question: string,
  diagnosis: CbmDiagnosis,
  project: CircuitProject,
  simulation: SimulationResult,
  activeQuest: QuestDefinition | null,
  mcuContext?: OfflineMcuContext | null
): string {
  const guard = evaluateRagGuardrail(question, { hasCircuitContext: true });
  if (!guard.allowed && guard.refusalReply) {
    return guard.refusalReply;
  }

  const autoAssemblyPrefix = guard.autoAssemblyRequested
    ? "Aku **tidak bisa merakitkan komponen atau memasang kabel secara otomatis** agar kamu benar-benar menguasai rangkaiannya — tapi aku akan menuntunmu langkah demi langkah!"
    : null;

  const finalizeReply = (paragraphs: string[]): string =>
    autoAssemblyPrefix ? [autoAssemblyPrefix, ...paragraphs].join("\n\n") : paragraphs.join("\n\n");

  const q = question.toLowerCase();

  const ledEntries = Object.entries(simulation.ledStates);
  const firstLedState = ledEntries[0]?.[1];
  const avoSummary = `Avometer (${simulation.avometer.mode}): ${simulation.avometer.displayValue} ${simulation.avometer.unit}`.trim();

  if (
    q.includes("kode") ||
    q.includes("error") ||
    q.includes("baris") ||
    q.includes("sintaks") ||
    q.includes("syntax") ||
    q.includes("sketch") ||
    q.includes("compile")
  ) {
    const errors = (mcuContext?.diagnostics ?? []).filter(
      (d) => d.severity === "error"
    );
    if (errors.length > 0) {
      const list = errors
        .slice(0, 3)
        .map((e) => `• **Baris ${e.line}:** ${e.message}`)
        .join("\n");
      return finalizeReply([
        `Aku membaca **${errors.length} error** di Code Editor (${mcuContext?.board === "esp32-devkit" ? "ESP32" : "Arduino Uno R3"}):\n${list}`,
        "Perbaiki baris yang disorot merah di editor, lalu klik **Verify** dan **Run** lagi. Pastikan setiap perintah diakhiri titik koma `;` dan nomor pin sesuai daftar pin board aktif.",
      ]);
    }
    if (mcuContext?.code?.trim()) {
      return finalizeReply([
        `Kode aktifmu pada **${mcuContext.board === "esp32-devkit" ? "ESP32 DevKit V1" : "Arduino Uno R3"}** belum mencatat error kompilasi.`,
        "Coba klik **Verify** di Code Editor untuk mengecek sintaks & pin, lalu pastikan kabel di breadboard terhubung ke nomor pin yang sama dengan yang ditulis di kode!",
      ]);
    }
  }

  if (q.includes("pembagi") || q.includes("potensio") || q.includes("divider")) {
    return finalizeReply([
      "Pada rangkaian **Pembagi Tegangan** (Potensiometer atau LDR + Resistor), tegangan keluaran dihitung dengan rumus bersusun:",
      "$$V_{\\text{out}} = V_{\\text{in}} \\cdot \\frac{R_2}{R_1 + R_2}$$",
      "Semakin besar rasio $\\frac{R_2}{R_1 + R_2}$, semakin tinggi tegangan yang terbaca pada kaki tengah (wiper) atau titik pertemuan sensor.",
    ]);
  }

  if (q.includes("rumus") && (q.includes("pwm") || q.includes("adc"))) {
    return finalizeReply([
      "Untuk **PWM** (`analogWrite(pin, nilai)` dengan rentang 0–255), rasio *duty cycle* dan tegangan rata-ratanya adalah:",
      "$$\\text{Duty Cycle} = \\frac{\\text{nilai}}{255} \\times 100\\%$$",
      "$$V_{\\text{rata}} = V_{\\text{logika}} \\cdot \\frac{\\text{nilai}}{255}$$",
      "Sedangkan pembacaan **ADC** mengubah tegangan analog menjadi angka digital (Arduino Uno 10-bit: 0–1023, ESP32 12-bit: 0–4095).",
    ]);
  }

  if (q.includes("ohm") || q.includes("resistor") || q.includes("hambatan") || q.includes("gosong") || q.includes("panas") || q.includes("rumus")) {
    return finalizeReply([
      "Berdasarkan prinsip **Hukum Ohm**, arus pada rangkaian seri LED dihitung dengan rumus:",
      "$$I = \\frac{V_{\\text{sumber}} - V_{\\text{LED}}}{R}$$",
      "Untuk LED merah ($V_{\\text{LED}} \\approx 2\\,\\text{V}$) pada sumber $5\\,\\text{V}$ dan target arus aman $15\\,\\text{mA} = 0{,}015\\,\\text{A}$:",
      "$$R = \\frac{5\\,\\text{V} - 2\\,\\text{V}}{0{,}015\\,\\text{A}} = 200\\,\\Omega$$",
      "Jadi nilai standar terdekat yang aman dipakai adalah **220 Ω** atau **330 Ω** (untuk GPIO ESP32 3,3 V cukup **100–220 Ω**).",
      firstLedState
        ? `Saat ini LED pertamamu terukur **${firstLedState.currentMa.toFixed(1)} mA**. Menurutmu, apakah nilai resistornya perlu diperbesar atau diperkecil?`
        : "Coba pasang resistor secara seri sebelum atau sesudah LED, lalu cek perubahan arusnya di panel properti!",
    ]);
  }

  if (
    q.includes("arduino") ||
    q.includes("esp32") ||
    q.includes("servo") ||
    q.includes("sg90") ||
    q.includes("pwm") ||
    q.includes("ldr") ||
    q.includes("rgb") ||
    q.includes("adc") ||
    q.includes("gpio") ||
    q.includes("mikrokontroler")
  ) {
    const ragDocs = retrieveRagSnippets(
      question,
      {
        components: project.components.map((c) => ({ type: c.type })),
        quest: activeQuest ? { title: activeQuest.title } : undefined,
      },
      2
    );
    const ragSummary = ragDocs.map((d) => `**${d.title}:** ${d.content}`);
    const guidance = activeQuest
      ? `Untuk misi **${activeQuest.title}**, ikuti langkah mandiri berikut tanpa melewatkan resistor pembatas & jalur **GND** bersama: ${activeQuest.objectives.slice(0, 2).join("; ")}.`
      : "Pastikan pin **GND** mikrokontroler terhubung ke rel negatif breadboard, lalu kendalikan pin GPIO/PWM lewat panel inspektor mikrokontroler.";
    return finalizeReply([...ragSummary, guidance]);
  }

  if (q.includes("ic") || q.includes("74ls") || q.includes("pull") || q.includes("gerbang") || q.includes("not") || q.includes("and") || q.includes("xor")) {
    return finalizeReply([
      "Pada **IC TTL seri 74LS** (14-pin DIP):",
      "• **Pin 14 (kiri atas)** wajib ke **+5V (VCC)** dan **Pin 7 (kanan bawah)** wajib ke **GND (0V)**.\n• Input TTL yang tidak dihubungkan ke GND akan mengambang (terbaca HIGH). Untuk membuat input LOW yang bersih saat saklar terbuka, gunakan resistor **pull-down ≤ 1 kΩ** (mis. 470 Ω atau 1 kΩ), bukan 10 kΩ.",
      "Coba periksa memakai mode **X-Ray** apakah kaki IC sudah berada di sisi atas dan bawah celah tengah breadboard, dan cek tegangan Pin 14 memakai Avometer V DC!",
    ]);
  }

  if (q.includes("avo") || q.includes("ukur") || q.includes("volt") || q.includes("ampere") || q.includes("arus")) {
    return finalizeReply([
      `Pembacaan saat ini → **${avoSummary}** (${simulation.avometer.subLabel}).`,
      "Aturan penting Avometer:\n• **V DC (Tegangan):** pasang probe Merah (+) & Hitam (COM) **paralel** terhadap komponen atau antara titik uji dan GND.\n• **mA DC (Arus):** pasang probe **seri** memutus jalur arus.\n• **Ω (Hambatan):** matikan **Daya OFF** terlebih dahulu agar pengukuran akurat.",
      "Titik mana yang sedang ingin kamu ukur sekarang?",
    ]);
  }

  if (
    q.includes("kenapa") ||
    q.includes("mati") ||
    q.includes("tidak nyala") ||
    q.includes("padam") ||
    q.includes("gagal") ||
    q.includes("petunjuk") ||
    q.includes("hint") ||
    q.includes("cara") ||
    q.includes("rangkai") ||
    q.includes("pasang") ||
    q.includes("sambung") ||
    q.includes("hubung") ||
    q.includes("langkah") ||
    q.includes("mulai")
  ) {
    if (diagnosis.hits.length > 0) {
      const top = diagnosis.hits[0];
      return finalizeReply([
        `**Analisis CBM Offline (${top.title}):**\n${top.explanation}`,
        `**Pertanyaan Pemandu:** ${top.socraticQuestion}`,
        `💡 *Petunjuk langkah:* ${top.hint}`,
      ]);
    }
    if (activeQuest) {
      return finalizeReply([
        `Untuk misi **${activeQuest.title}**, pastikan komponen berikut sudah terpasang dan terhubung membentuk loop lengkap: ${activeQuest.objectives.slice(0, 2).join("; ")}.`,
        diagnosis.nextSocraticPrompt,
      ]);
    }
  }

  if (diagnosis.hits.length > 0) {
    const top = diagnosis.hits[0];
    return finalizeReply([
      `Status rangkaian (${project.components.length} komponen, ${project.wires.length} kabel): ditemukan **${top.title}**.`,
      `${top.explanation}\n\n**Coba pikirkan:** ${top.socraticQuestion}`,
    ]);
  }

  return finalizeReply([
    `Saat ini rangkaianmu memiliki **${project.components.length} komponen** dan **${project.wires.length} kabel**, dengan kondisi **Safety Log bersih** (${avoSummary}).`,
    diagnosis.nextSocraticPrompt,
  ]);
}

export function buildCircuitTelemetrySummary(
  project: CircuitProject,
  simulation: SimulationResult,
  activeQuest: QuestDefinition | null,
  validationResult: QuestValidationResult | null,
  mcuContext?: OfflineMcuContext | null
): Record<string, unknown> {
  return {
    mode: activeQuest ? "quest" : "free-lab",
    quest: activeQuest
      ? {
          id: activeQuest.id,
          title: activeQuest.title,
          objectives: activeQuest.objectives,
        }
      : null,
    activeSupplyOn: simulation.activeSupplyOn,
    componentCount: project.components.length,
    wireCount: project.wires.length,
    components: project.components.map((c) => ({
      id: c.id,
      type: c.type,
      label: c.label,
      props: c.props,
    })),
    ledStates: simulation.ledStates,
    servoStates: simulation.servoStates ?? {},
    rgbLedStates: simulation.rgbLedStates ?? {},
    motorStates: simulation.motorStates ?? {},
    capacitorStates: simulation.capacitorStates ?? {},
    mcuStates: simulation.mcuStates ?? {},
    icStates: Object.fromEntries(
      Object.entries(simulation.icStates).map(([id, st]) => [
        id,
        {
          powered: st.powered,
          vccVoltage: st.vccVoltage,
          gndVoltage: st.gndVoltage,
          warnings: st.warnings,
        },
      ])
    ),
    avometer: {
      mode: simulation.avometer.mode,
      displayValue: simulation.avometer.displayValue,
      unit: simulation.avometer.unit,
      status: simulation.avometer.status,
      redTarget: simulation.avometer.redTargetLabel,
      blackTarget: simulation.avometer.blackTargetLabel,
    },
    diagnostics: simulation.diagnostics.map((d) => ({
      code: d.code,
      severity: d.severity,
      title: d.title,
      message: d.message,
    })),
    lastValidation: validationResult
      ? {
          passed: validationResult.passed,
          scorePercent: validationResult.scorePercent,
          checks: validationResult.checks,
        }
      : null,
    mcuCodeSummary: mcuContext
      ? {
          board: mcuContext.board,
          hasCode: Boolean(mcuContext.code.trim()),
          errorCount: (mcuContext.diagnostics ?? []).filter(
            (d) => d.severity === "error"
          ).length,
          diagnostics: (mcuContext.diagnostics ?? []).slice(0, 5),
        }
      : null,
  };
}
