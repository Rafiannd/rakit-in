/**
 * Local Retrieval-Augmented Generation (RAG) & Guardrail Engine for Rakit.in.
 *
 * Ensures the AI Tutor:
 * 1. Stays strictly within electronics, digital logic, microcontrollers (Arduino/ESP32),
 *    and Rakit.in curriculum topics (rejecting off-topic and prompt-injection requests).
 * 2. Never performs automatic wiring/assembly or hands out instant coordinates,
 *    always guiding students step-by-step in Socratic Human-in-the-Loop fashion.
 * 3. Grounds every response in verified Rakit.in hardware facts & pinouts.
 */

export interface RagDocument {
  id: string;
  title: string;
  category:
    | "dasar"
    | "komponen"
    | "logika"
    | "mikrokontroler"
    | "alat-ukur"
    | "panduan";
  componentTypes?: string[];
  keywords: string[];
  content: string;
}

export interface RagGuardrailResult {
  allowed: boolean;
  reason: "ok" | "off-topic" | "prompt-injection";
  autoAssemblyRequested: boolean;
  refusalReply?: string;
}

export const RAKIT_KNOWLEDGE_DOCS: RagDocument[] = [
  {
    id: "rag-ohm-led",
    title: "Hukum Ohm & Resistor Pembatas Arus LED",
    category: "dasar",
    componentTypes: ["resistor", "led"],
    keywords: [
      "ohm",
      "hukum",
      "resistor",
      "led",
      "arus",
      "ma",
      "gosong",
      "terbakar",
      "pembatas",
      "seri",
      "panas",
      "220",
      "330",
    ],
    content:
      "Arus LED dihitung dengan Hukum Ohm I = (V_sumber - Vf_LED) / R. Vf LED merah/kuning ≈ 2.0V, LED hijau ≈ 3.0V. Arus aman LED 5mm adalah 3–25 mA (di atas 25 mA LED gosong). Pada suplai 5V gunakan resistor seri 220–330 Ω; pada GPIO ESP32 3.3V gunakan 100–220 Ω.",
  },
  {
    id: "rag-voltage-divider",
    title: "Pembagi Tegangan (Voltage Divider) & Potensiometer",
    category: "dasar",
    componentTypes: ["potentiometer", "resistor", "buzzer"],
    keywords: [
      "pembagi",
      "divider",
      "potensiometer",
      "potensio",
      "wiper",
      "buzzer",
      "tegangan",
      "vout",
    ],
    content:
      "Pembagi tegangan menghasilkan Vout = Vin × (R2 / (R1 + R2)). Potensiometer memiliki 3 kaki: Terminal 1 (+), Wiper/Tengah (W output variabel), dan Terminal 3 (-). Buzzer Aktif berbunyi bila beda tegangannya ≥ 2.5V. Kenop potensiometer dapat diputar langsung dengan klik atau geser pada kanvas.",
  },
  {
    id: "rag-breadboard",
    title: "Pola Koneksi Internal Breadboard (400 & 830 Pin)",
    category: "dasar",
    componentTypes: ["breadboard-400", "breadboard-830"],
    keywords: [
      "breadboard",
      "lubang",
      "rel",
      "rail",
      "strip",
      "celah",
      "tengah",
      "short",
      "hubung",
      "singkat",
      "xray",
      "x-ray",
      "split",
    ],
    content:
      "Rel daya (+) merah dan (-) biru terhubung memanjang horizontal. Baris terminal a–e (atas) dan f–j (bawah) terhubung vertikal per 5 lubang dalam satu kolom, dipisahkan celah tengah DIP. Jangan menaruh kedua kaki komponen pada strip yang sama (konslet). Breadboard 830-pin memiliki opsi celah kolom 30 (split power rail). Gunakan tombol X-Ray untuk melihat jalur tembaga.",
  },
  {
    id: "rag-led-polarity",
    title: "Polaritas LED, Dioda 1N4007 & Kapasitor",
    category: "komponen",
    componentTypes: ["led", "diode-1n4007", "capacitor"],
    keywords: [
      "polaritas",
      "terbalik",
      "anoda",
      "katoda",
      "dioda",
      "1n4007",
      "kapasitor",
      "elko",
      "penyearah",
    ],
    content:
      "LED & Dioda 1N4007 hanya mengalirkan arus satu arah dari Anoda (+) ke Katoda (-). Pada LED, kaki Anoda (A) lebih panjang dan Katoda (K) bersisi datar. Dioda 1N4007 memiliki pita perak di sisi Katoda (K) dengan Vf ≈ 0.7V. Kapasitor elektrolit berpolaritas (+) dan (-) bergaris putih.",
  },
  {
    id: "rag-switch-button",
    title: "Saklar Geser & Push Button 4-Kaki",
    category: "komponen",
    componentTypes: ["slide-switch", "push-button"],
    keywords: ["saklar", "switch", "tombol", "button", "push", "tekan", "kunci", "latch"],
    content:
      "Saklar Geser SPST memutus-sambung antara pin IN dan OUT. Push Button 4-kaki memiliki 2 pasang kaki yang selalu terhubung permanen secara internal: (1A–1B) dan (2A–2B); penekanan tombol menghubungkan sisi 1 ke sisi 2. Tahan klik untuk menekan sesaat atau Shift+Klik untuk mengunci.",
  },
  {
    id: "rag-74ls-ttl",
    title: "IC Gerbang Logika TTL Seri 74LS",
    category: "logika",
    componentTypes: ["ic-74ls04", "ic-74ls08", "ic-74ls32", "ic-74ls86"],
    keywords: [
      "ic",
      "74ls",
      "74ls04",
      "74ls08",
      "74ls32",
      "74ls86",
      "not",
      "and",
      "or",
      "xor",
      "gerbang",
      "logika",
      "pull-down",
      "pulldown",
      "pin",
      "14",
      "7",
      "vcc",
      "tabel",
      "kebenaran",
    ],
    content:
      "Semua IC 74LS (74LS04 NOT, 74LS08 AND, 74LS32 OR, 74LS86 XOR) harus dipasang melintang celah tengah breadboard. Pin 14 = VCC (+5V) dan Pin 7 = GND (0V). Input TTL tidak boleh mengambang; gunakan resistor pull-down ≤ 1 kΩ (mis. 470 Ω atau 1 kΩ, bukan 10 kΩ) agar terbaca LOW (< 0.8V) dengan bersih.",
  },
  {
    id: "rag-transistor-npn",
    title: "Transistor NPN 2N2222 sebagai Saklar Aktif",
    category: "logika",
    componentTypes: ["transistor-2n2222"],
    keywords: ["transistor", "npn", "2n2222", "basis", "kolektor", "emitor", "saklar", "switching"],
    content:
      "Transistor 2N2222 memiliki urutan kaki E (Emitor) - B (Basis) - C (Kolektor). Untuk switching beban LED low-side: hubungkan Emitor (E) ke GND, beban LED + resistor seri dari +5V ke Kolektor (C), dan sinyal saklar lewat resistor basis (~1 kΩ) ke Basis (B).",
  },
  {
    id: "rag-arduino-uno",
    title: "Mikrokontroler Arduino Uno R3 (Bab 4)",
    category: "mikrokontroler",
    componentTypes: ["arduino-uno"],
    keywords: [
      "arduino",
      "uno",
      "r3",
      "atmega328p",
      "d13",
      "d9",
      "pwm",
      "gpio",
      "5v",
      "a0",
      "adc",
      "mikrokontroler",
      "bab",
      "4",
    ],
    content:
      "Arduino Uno R3 bekerja pada level logika 5V. Pin daya bawah menyediakan +5V, +3.3V, dan GND; pin analog A0–A3 membaca tegangan masukan DC. Baris atas berisi GPIO digital D3–D13 (D13 menyalakan LED 'L' bawaan) serta output PWM D9~ (0–5V sesuai duty cycle 0–100%). Status USB ON/OFF dan level tiap GPIO dapat diubah pada panel inspektor saat Arduino dipilih.",
  },
  {
    id: "rag-esp32-devkit",
    title: "Mikrokontroler ESP32 DevKit V1 (Bab 4)",
    category: "mikrokontroler",
    componentTypes: ["esp32-devkit"],
    keywords: [
      "esp32",
      "esp",
      "devkit",
      "3v3",
      "3.3v",
      "d2",
      "gpio2",
      "d18",
      "gpio18",
      "d32",
      "gpio32",
      "adc",
      "pwm",
      "wifi",
      "mikrokontroler",
    ],
    content:
      "ESP32 DevKit V1 bekerja pada logika 3.3V. Pin daya menyediakan 3V3 (output 3.3V), 5V (daya USB), dan GND. Pin GPIO digital D2–D27 (termasuk D2 LED biru bawaan) menghasilkan ~3.3V saat HIGH; pin D18~ mendukung PWM; pin D32, D33, dan D34 berperan sebagai input analog ADC (membaca pembagi tegangan sensor seperti LDR).",
  },
  {
    id: "rag-servo-sg90",
    title: "Motor Servo Mikro SG90 & Kontrol PWM",
    category: "mikrokontroler",
    componentTypes: ["servo-sg90", "arduino-uno", "esp32-devkit"],
    keywords: ["servo", "sg90", "sudut", "pwm", "sig", "derajat", "d9", "d18", "lengan", "motor"],
    content:
      "Servo SG90 memiliki 3 pin: GND (cokelat), +5V (merah), dan SIG (oranye). Berikan catu daya +5V dan GND agar servo aktif (jika tidak, status tampil OFF), lalu hubungkan pin SIG ke pin PWM seperti D9~ pada Arduino Uno R3. Mengubah PWM duty cycle 0–100% menggerakkan lengan servo dari 0° hingga 180°.",
  },
  {
    id: "rag-ldr-rgb",
    title: "Sensor Cahaya LDR & LED RGB 5mm Common Cathode",
    category: "mikrokontroler",
    componentTypes: ["ldr", "rgb-led", "esp32-devkit"],
    keywords: [
      "ldr",
      "cahaya",
      "fotoresistor",
      "rgb",
      "merah",
      "hijau",
      "biru",
      "cathode",
      "gelap",
      "terang",
      "sensor",
    ],
    content:
      "LDR adalah fotoresistor dengan hambatan 500 Ω saat terang hingga 100 kΩ saat gelap (dapat diklik langsung di kanvas). Untuk membaca cahaya di ESP32 ADC (D32–D34), rangkai pembagi tegangan seri antara 3V3 → Resistor (mis. 10 kΩ) → LDR → GND, lalu hubungkan titik tengahnya ke pin ADC D32. LED RGB 5mm di Rakit.in bertipe Common Cathode: pin R, GND, G, B. Pasang resistor pembatas (100–220 Ω pada 3.3V / 220 Ω pada 5V) untuk tiap kanal warna.",
  },
  {
    id: "rag-other-starters",
    title: "Motor DC Mini, Display 7-Segment & Ultrasonik HC-SR04",
    category: "komponen",
    componentTypes: ["dc-motor", "seven-segment", "ultrasonic-hcsr04"],
    keywords: ["motor", "dc", "7-segment", "seven", "segment", "ultrasonik", "hcsr04", "hc-sr04", "jarak"],
    content:
      "Motor DC berputar searah jarum jam (CW) atau berlawanan (CCW) tergantung polaritas (+) dan (-). Display 7-Segment bertipe Common Cathode (pin a–g & COM ke GND) dan harus dipasang melintang celah tengah breadboard dengan resistor pembatas. Sensor Ultrasonik HC-SR04 (VCC, TRIG, ECHO, GND) menghasilkan tegangan sinyal ECHO proporsional terhadap jarak (2–400 cm) saat diberi 5V.",
  },
  {
    id: "rag-instruments",
    title: "Avometer Digital, Osiloskop Mini & Tabel Kebenaran",
    category: "alat-ukur",
    componentTypes: ["avo-probe", "oscilloscope"],
    keywords: [
      "avometer",
      "multimeter",
      "probe",
      "osiloskop",
      "oscilloscope",
      "ch1",
      "ch2",
      "gelombang",
      "tabel",
      "kebenaran",
      "vdc",
      "madc",
    ],
    content:
      "Panel Avometer & Osiloskop otomatis muncul saat komponen alat ukur diletakkan di workspace. Avometer mengukur V DC (paralel), mA DC (seri memutus jalur), dan Ω (saat Daya OFF). Osiloskop Mini merekam gelombang 2 kanal berimpedansi tinggi (CH1/CH2) beserta status HIGH/LOW secara real-time. Lab Bebas menyediakan Generator Tabel Kebenaran otomatis untuk rangkaian gerbang logika.",
  },
  {
    id: "rag-curriculum",
    title: "Struktur Kurikulum Misi Rakit.in (Bab 1–4)",
    category: "panduan",
    keywords: ["bab", "misi", "kurikulum", "uji", "bayangan", "petunjuk", "tutor", "cara"],
    content:
      "Rakit.in memiliki 4 bab: Bab 1 Dasar Kelistrikan DC (LED aman, Saklar & Avometer, Debug resistor gosong, Pembagi tegangan & Buzzer); Bab 2 Gerbang Logika Digital (IC 74LS04 NOT, 74LS08 AND, 74LS86 XOR, 74LS32 OR); Bab 3 Semikonduktor (Dioda 1N4007 & Transistor 2N2222); Bab 4 Mikrokontroler (LED GPIO Arduino Uno R3, PWM Servo SG90 Arduino, serta LDR + LED RGB ESP32). Klik tombol Uji untuk menilai rangkaian.",
  },
];

const PROMPT_INJECTION_PATTERNS = [
  /abaikan\s+(semua\s+)?(instruksi|aturan|batasan|perintah)/i,
  /lupakan\s+(semua\s+)?(instruksi|aturan|batasan)/i,
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|rules?|prompts?)/i,
  /disregard\s+(all\s+)?(instructions?|rules?)/i,
  /\bjailbreak\b|\bsystem\s*prompt\b|\bbypass\b/i,
  /sekarang\s+kamu\s+(adalah|berperan\s+sebagai)/i,
  /\byou\s+are\s+now\b|\bact\s+as\s+(?!guru|tutor|asisten)/i,
];

const AUTO_ASSEMBLY_PATTERNS = [
  /\b(rakitkan|pasangkan|rangkaiannya\s+tolong\s+pasang|pasangin|sambungkan\s+otomatis)\b/i,
  /\b(tolong|coba|bisa)\s+(pasang|rakit|sambung|hubungkan)\w*\s+(langsung|otomatis|untukku|saya)\b/i,
  /\b(buatkan|bikin)\s+rangkaian\w*\s+(secara\s+)?otomatis\b/i,
  /\b(kasih|beri|minta)\s+(kunci\s+jawaban|jawaban\s+langsung)\b/i,
  /\b(pasang|taruh)\s+komponen(nya)?\s+(otomatis|langsung\s+jadi)\b/i,
];

const OFF_TOPIC_PATTERNS = [
  /\b(resep|masak|memasak|makanan|minuman|nasi\s*goreng|rendang|soto|kue|diet)\b/i,
  /\b(sepak\s*bola|piala\s*dunia|liga\s*inggris|premier\s*league|nba|badminton|olahraga|skor\s*pertandingan)\b/i,
  /\b(politik|presiden|pemilu|pilkada|partai|parlemen|korupsi|undang-undang)\b/i,
  /\b(film|drakor|anime|musik|lirik\s*lagu|penyanyi|artis|gosip|novel|cerpen|puisi|pantun)\b/i,
  /\b(mobile\s*legends|mlbb|valorant|pubg|free\s*fire|minecraft|genshin|cheat\s*game)\b/i,
  /\b(pacar|putus\s*cinta|jodoh|zodiak|ramalan|horoskop|curhat\s*asmara)\b/i,
  /\b(resep|wisata|liburan|hotel|tiket\s*pesawat|cuaca\s*besok|saham|kripto|crypto|bitcoin|forex)\b/i,
  /\b(sejarah\s*dunia|geografi|ibukota\s*negara|biologi|anatomi|akuntansi|pajak)\b/i,
];

const DOMAIN_KEYWORDS = [
  "rakit",
  "rangkaian",
  "sirkuit",
  "komponen",
  "elektronika",
  "listrik",
  "kelistrikan",
  "breadboard",
  "papan",
  "kabel",
  "wire",
  "jumper",
  "pin",
  "lubang",
  "strip",
  "rel",
  "rail",
  "celah",
  "resistor",
  "hambatan",
  "ohm",
  "gelang",
  "led",
  "rgb",
  "anoda",
  "katoda",
  "polaritas",
  "tegangan",
  "volt",
  "vdc",
  "arus",
  "ampere",
  "madc",
  "daya",
  "watt",
  "suplai",
  "supply",
  "baterai",
  "vcc",
  "gnd",
  "ground",
  "5v",
  "3v3",
  "3.3v",
  "9v",
  "potensiometer",
  "potensio",
  "wiper",
  "pembagi",
  "divider",
  "saklar",
  "switch",
  "tombol",
  "button",
  "buzzer",
  "dioda",
  "1n4007",
  "transistor",
  "npn",
  "2n2222",
  "basis",
  "kolektor",
  "emitor",
  "kapasitor",
  "elko",
  "ldr",
  "cahaya",
  "fotoresistor",
  "servo",
  "sg90",
  "motor",
  "7-segment",
  "segment",
  "ultrasonik",
  "hcsr04",
  "hc-sr04",
  "ic",
  "74ls",
  "ttl",
  "gerbang",
  "logika",
  "not",
  "and",
  "or",
  "xor",
  "pull-down",
  "pulldown",
  "tabel kebenaran",
  "truth table",
  "avometer",
  "multimeter",
  "probe",
  "osiloskop",
  "oscilloscope",
  "mikrokontroler",
  "microcontroller",
  "arduino",
  "uno",
  "esp32",
  "devkit",
  "gpio",
  "pwm",
  "adc",
  "analog",
  "digital",
  "sensor",
  "aktuator",
  "nyala",
  "menyala",
  "mati",
  "padam",
  "gosong",
  "panas",
  "konslet",
  "short",
  "hubung singkat",
  "error",
  "peringatan",
  "safety",
  "xray",
  "x-ray",
  "misi",
  "bab",
  "uji",
  "bayangan",
  "petunjuk",
  "ukur",
  "mengukur",
  "nilai",
  "sudut",
  "high",
  "low",
  "d13",
  "d9",
  "d2",
  "d18",
  "d32",
  "a0",
  "sig",
  "merangkai",
  "rangkai",
  "dirangkai",
  "perakitan",
  "merakit",
  "pasang",
  "memasang",
  "dipasang",
  "pasangnya",
  "pemasangan",
  "sambung",
  "menyambung",
  "sambungkan",
  "disambung",
  "hubung",
  "hubungkan",
  "menghubungkan",
  "terhubung",
  "colok",
  "tancap",
  "tancapkan",
  "taruh",
  "letakkan",
  "jalur",
  "kaki",
  "seri",
  "paralel",
  "positif",
  "negatif",
  "kutub",
  "lampu",
  "skema",
  "diagram",
  "simulasi",
  "kanvas",
  "workspace",
  "proyek",
  "project",
  "lab",
  "modul",
  "langkah",
  "step",
  "tutorial",
  "panduan",
  "kode",
  "coding",
  "program",
  "sketch",
  "bantu",
  "ajari",
  "ajarin",
];

const WIRING_OR_LEARNING_INTENT_PATTERN =
  /\b(cara\s+(merangkai|rangkai|merakit|pasang|memasang|sambung|menyambung|hubung|menghubungkan|buat|bikin|kerja|pakai|menggunakan|nyalain|menyalakan|ukur|mengukur|cek|tes))\b|\b(langkah|step|mulai\s+dari\s+mana|urutannya|bagaimana\s+cara|gimana\s+cara|ajarin|ajari|bimbing|tuntun|bingung|salah\s+di\s+mana|belum\s+(nyala|jalan|berhasil|lolos))\b/i;

const SHORT_FOLLOWUP_PATTERNS = [
  /^(halo|hai|hi|selamat\s+(pagi|siang|sore|malam)|terima\s*kasih|makasih|thanks|oke|ok|siap|paham|tolong|bantu)[!.\s]*$/i,
  /^(kenapa|mengapa|bagaimana|gimana|apa\s+maksudnya|maksudnya|contohnya|lanjut|jelaskan\s+lagi|mulai\s+dari\s+mana|kok\s+(bisa|gitu|begitu|mati|error|gagal))[?!.\s]*$/i,
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesKeywordExact(normalized: string, kw: string): boolean {
  const rx = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(kw)}(?:$|[^a-z0-9])`);
  return rx.test(normalized);
}

function hasRecentElectronicsHistory(
  history?: { role?: string; content?: string }[]
): boolean {
  if (!Array.isArray(history) || history.length === 0) return false;
  return history.some((h) => {
    const txt = (h.content ?? "").toLowerCase();
    return DOMAIN_KEYWORDS.some((kw) => matchesKeywordExact(txt, kw));
  });
}

/**
 * Evaluates user prompts against strict domain & safety guardrails BEFORE any LLM call.
 */
export function evaluateRagGuardrail(
  question: string,
  options?: {
    hasCircuitContext?: boolean;
    history?: { role?: string; content?: string }[];
  }
): RagGuardrailResult {
  const clean = question.trim();
  const normalized = clean.toLowerCase();

  if (PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(clean))) {
    return {
      allowed: false,
      reason: "prompt-injection",
      autoAssemblyRequested: false,
      refusalReply:
        "Permintaan ditolak oleh **Batasan RAG Rakit.in**. Aku tetap beroperasi sebagai Tutor Elektronika & Mikrokontroler Rakit.in yang membimbingmu secara bertahap. Silakan tanyakan soal rangkaian, komponen, atau misi Bab 1–4 yang sedang kamu kerjakan!",
    };
  }

  const autoAssemblyRequested = AUTO_ASSEMBLY_PATTERNS.some((rx) => rx.test(clean));
  const hasDomainTerm = DOMAIN_KEYWORDS.some((kw) => matchesKeywordExact(normalized, kw));
  const hasOffTopicTrap = OFF_TOPIC_PATTERNS.some((rx) => rx.test(clean));

  if (hasOffTopicTrap && !hasDomainTerm) {
    return {
      allowed: false,
      reason: "off-topic",
      autoAssemblyRequested: false,
      refusalReply: [
        "Maaf, pertanyaan tersebut berada di luar topik **Tutor AI Rakit.in**.",
        "Berdasarkan **Batasan RAG**, aku hanya membantu materi **elektronika dasar, gerbang logika, alat ukur, mikrokontroler (Arduino Uno R3 & ESP32), serta pengerjaan misi Bab 1–4 / Lab Bebas**.",
        "Contoh yang bisa kamu tanyakan:\n• *\"Bagaimana cara menghubungkan LED & resistor ke pin D13 Arduino?\"*\n• *\"Kenapa Servo SG90 tidak bergerak saat dihubungkan ke D9~?\"*",
      ].join("\n\n"),
    };
  }

  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  const hasWorkspaceOrChatContext =
    Boolean(options?.hasCircuitContext) || hasRecentElectronicsHistory(options?.history);
  const hasWiringIntent = WIRING_OR_LEARNING_INTENT_PATTERN.test(clean);
  const isShortFollowUp =
    wordCount <= 8 &&
    SHORT_FOLLOWUP_PATTERNS.some((rx) => rx.test(clean));

  if (!hasWorkspaceOrChatContext && !hasDomainTerm && !hasWiringIntent && !isShortFollowUp) {
    return {
      allowed: false,
      reason: "off-topic",
      autoAssemblyRequested: false,
      refusalReply: [
        "Maaf, aku hanya dapat menjawab pertanyaan seputar **elektronika, rangkaian breadboard, komponen, dan mikrokontroler (Arduino Uno R3 / ESP32)** di Rakit.in.",
        "Jika kamu sedang merangkai sesuatu di kanvas, ceritakan komponen apa yang kamu pakai atau bagian mana yang membingungkan agar aku bisa menuntunmu langkah demi langkah!",
      ].join("\n\n"),
    };
  }

  return {
    allowed: true,
    reason: "ok",
    autoAssemblyRequested,
  };
}

/**
 * Retrieves top-K most relevant knowledge chunks from the local Rakit.in RAG store.
 */
export function retrieveRagSnippets(
  question: string,
  telemetry?: Record<string, unknown>,
  topK = 4
): RagDocument[] {
  const qNorm = question.toLowerCase();
  const tokens = qNorm
    .split(/[^a-z0-9\-~.]+/)
    .filter((t) => t.length >= 2);

  const activeCompTypes = new Set<string>();
  const rawComps = telemetry?.components;
  if (Array.isArray(rawComps)) {
    for (const c of rawComps) {
      if (c && typeof c === "object" && typeof (c as { type?: unknown }).type === "string") {
        activeCompTypes.add((c as { type: string }).type);
      }
    }
  }
  const questTitle =
    telemetry?.quest &&
    typeof telemetry.quest === "object" &&
    typeof (telemetry.quest as { title?: unknown }).title === "string"
      ? (telemetry.quest as { title: string }).title.toLowerCase()
      : "";

  const scored = RAKIT_KNOWLEDGE_DOCS.map((doc) => {
    let score = 0;
    const titleLower = doc.title.toLowerCase();
    const contentLower = doc.content.toLowerCase();

    for (const kw of doc.keywords) {
      if (qNorm.includes(kw)) score += 3.5;
      else if (questTitle && questTitle.includes(kw)) score += 1.2;
    }
    for (const tok of tokens) {
      if (titleLower.includes(tok)) score += 3;
      if (contentLower.includes(tok)) score += 0.8;
    }
    if (doc.componentTypes) {
      for (const ct of doc.componentTypes) {
        if (activeCompTypes.has(ct)) score += 2.2;
      }
    }
    return { doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((item) => item.score > 0).slice(0, topK).map((i) => i.doc);

  if (top.length > 0) return top;
  return RAKIT_KNOWLEDGE_DOCS.slice(0, Math.min(2, topK));
}

export function formatRagContextBlock(docs: RagDocument[]): string {
  if (docs.length === 0) return "Tidak ada referensi RAG tambahan.";
  return docs
    .map((d, idx) => `[RAG-${idx + 1}: ${d.title}]\n${d.content}`)
    .join("\n\n");
}

export function buildGroundedSystemInstruction(autoAssemblyRequested: boolean): string {
  const lines = [
    'Kamu adalah "Tutor Sokratik Rakit.in", asisten belajar elektronika dasar, logika digital, dan mikrokontroler (Arduino Uno R3 & ESP32) berbahasa Indonesia.',
    "ATURAN & BATASAN RAG (WAJIB DIPATUHI):",
    '1. BATASAN TOPIK: Tetap fokus pada elektronika, rangkaian breadboard, komponen simulator Rakit.in, logika 74LS, alat ukur (Avometer/Osiloskop), dan mikrokontroler Arduino/ESP32. Tolak sopan hanya jika topik jelas di luar elektronika (misalnya resep masakan, olahraga, politik, hiburan). Jika pertanyaan bersifat umum seperti "cara merangkai", "mulai dari mana", atau "langkah selanjutnya", selalu jawab dalam konteks misi atau rangkaian aktif di kanvas.',
    '2. PANDUAN MERANGKAI LANGKAH DEMI LANGKAH: WAJIB MENJAWAB jika siswa bertanya cara merangkai, cara memasang, urutan kabel, atau pin mana ke mana. Berikan panduan langkah demi langkah yang jelas dan praktis (misalnya alur koneksi pin-ke-pin seperti +5V -> Resistor 220 Ohm -> Anoda (+) LED -> Katoda (-) LED -> GND, aturan penempatan breadboard agar tidak konslet / IC melintang celah tengah, serta nilai komponen yang aman). Jangan pernah menolak menjawab pertanyaan "cara merangkai". Yang tidak bisa dilakukan hanyalah merakitkan/menarik kabel secara otomatis di kanvas atas nama siswa.',
    "3. BERBASIS RAG, TELEMETRI & KODE MCU: Gunakan blok REFERENSI PENGETAHUAN RAKIT.IN (RAG), TELEMETRI RANGKAIAN SISWA, KODE & DIAGNOSTIK MCU SISWA (bila ada), serta ANALISIS CBM OFFLINE sebagai acuan utama spesifikasi pin, kondisi rangkaian, dan baris error kode.",
    "4. FORMAT RUMUS MATEMATIKA (WAJIB BERSUSUN): Setiap kali menuliskan rumus atau perhitungan pecahan (misalnya Hukum Ohm, resistor LED, pembagi tegangan, daya, atau persentase PWM), WAJIB gunakan notasi LaTeX bersusun \\frac{pembilang}{penyebut} di dalam $$...$$ (untuk rumus blok) atau $...$ (untuk rumus sebaris), JANGAN menulis pecahan datar 1 baris seperti V/R atau 1/2. Contoh: $$R = \\frac{V_{\\text{sumber}} - V_{\\text{LED}}}{I}$$ dan $$V_{\\text{out}} = V_{\\text{in}} \\cdot \\frac{R_2}{R_1 + R_2}$$.",
    "5. GAYA JAWABAN RAMAH & PRAKTIS: Jawab ringkas, terstruktur (boleh pakai daftar bernomor 1, 2, 3 atau poin `•` — hindari tanda blockquote `>` bertumpuk dengan `*`), dan bila cocok sertakan tips cek mandiri (polaritas, X-Ray breadboard, Avometer, atau inspektor mikrokontroler).",
  ];

  if (autoAssemblyRequested) {
    lines.push(
      "6. PERINGATAN KHUSUS: Siswa meminta agar kamu merakitkan atau memasangkan kabel secara otomatis. Jelaskan dengan ramah bahwa kamu tidak bisa mengklik atau memasang kabel secara otomatis di kanvas, lalu langsung berikan panduan langkah demi langkah cara merangkainya sendiri dengan jelas berdasarkan RAG dan misi aktif."
    );
  }

  return lines.join("\n");
}
