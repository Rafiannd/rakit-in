import type { McuBoardType } from "@/engine/mcuBoardSpec";

export interface McuCodeTemplate {
  id: string;
  board: McuBoardType;
  title: string;
  description: string;
  code: string;
}

export const MCU_CODE_TEMPLATES: McuCodeTemplate[] = [
  {
    id: "arduino-blink",
    board: "arduino-uno",
    title: "Blink LED (Pin 13)",
    description: "Mengedipkan LED bawaan 'L' dan pin D13 setiap 500 ms dengan log Serial.",
    code: `// Blink LED pada Arduino Uno R3 (Pin D13)
const int LED_PIN = LED_BUILTIN; // Pin 13

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Arduino Uno R3 siap! Memulai Blink D13...");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.println("LED D13: ON (HIGH)");
  delay(500);

  digitalWrite(LED_PIN, LOW);
  Serial.println("LED D13: OFF (LOW)");
  delay(500);
}
`,
  },
  {
    id: "arduino-button-sensor",
    board: "arduino-uno",
    title: "Baca Tombol & Sensor (D7 & A0)",
    description: "Membaca tombol INPUT_PULLUP di D7 dan tegangan analog A0, lalu menampilkan ke Serial.",
    code: `// Baca Tombol (D7) dan Sensor Analog (A0) pada Arduino Uno R3
const int BUTTON_PIN = 7;
const int SENSOR_PIN = A0;
const int LED_PIN = 13;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Monitor Tombol D7 & ADC A0 aktif.");
}

void loop() {
  int tombol = digitalRead(BUTTON_PIN);
  int nilaiAdc = analogRead(SENSOR_PIN);
  float volt = nilaiAdc * (5.0 / 1023.0);

  // Tombol INPUT_PULLUP bernilai LOW saat ditekan ke GND
  if (tombol == LOW) {
    digitalWrite(LED_PIN, HIGH);
  } else {
    digitalWrite(LED_PIN, nilaiAdc > 512 ? HIGH : LOW);
  }

  Serial.print("D7=");
  Serial.print(tombol == LOW ? "TEKAN" : "LEPAS");
  Serial.print(" | A0=");
  Serial.print(nilaiAdc);
  Serial.print(" (");
  Serial.print(volt);
  Serial.println(" V)");

  delay(350);
}
`,
  },
  {
    id: "arduino-serial",
    board: "arduino-uno",
    title: "Serial Monitor Interaktif",
    description: "Kontrol LED D13 dengan mengirim '1' (ON) atau '0' (OFF) lewat input Serial Monitor.",
    code: `// Kontrol LED D13 via Serial Monitor
const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);
  Serial.begin(9600);
  Serial.println("Kirim '1' untuk menyalakan LED D13, '0' untuk mematikan.");
}

void loop() {
  if (Serial.available() > 0) {
    char perintah = Serial.read();
    if (perintah == '1') {
      digitalWrite(LED_PIN, HIGH);
      Serial.println("Perintah diterima [1] -> LED D13 ON");
    } else if (perintah == '0') {
      digitalWrite(LED_PIN, LOW);
      Serial.println("Perintah diterima [0] -> LED D13 OFF");
    }
  }
  delay(80);
}
`,
  },
  {
    id: "arduino-servo-pwm",
    board: "arduino-uno",
    title: "PWM & Sweep Servo (D9~)",
    description: "Menggerakkan Servo SG90 di pin PWM D9~ secara bertahap dari 0° ke 180°.",
    code: `// Sweep Servo SG90 / Output PWM pada Pin D9~
#include <Servo.h>

Servo servoSaya;

void setup() {
  servoSaya.attach(9);
  Serial.begin(9600);
  Serial.println("Sweep Servo SG90 di D9~ dimulai!");
}

void loop() {
  for (int sudut = 0; sudut <= 180; sudut += 45) {
    servoSaya.write(sudut);
    Serial.print("Sudut Servo D9~: ");
    Serial.print(sudut);
    Serial.println(" deg");
    delay(450);
  }
}
`,
  },
  {
    id: "esp32-blink",
    board: "esp32-devkit",
    title: "Blink LED (GPIO 2)",
    description: "Mengedipkan LED biru bawaan ESP32 pada GPIO 2 (D2) setiap 500 ms.",
    code: `// Blink LED Biru Bawaan ESP32 DevKit V1 (GPIO 2)
const int LED_GPIO = 2;

void setup() {
  pinMode(LED_GPIO, OUTPUT);
  Serial.begin(115200);
  Serial.println("ESP32 DevKit V1 siap! Memulai Blink GPIO 2...");
}

void loop() {
  digitalWrite(LED_GPIO, HIGH);
  Serial.println("GPIO 2: HIGH (3.3V)");
  delay(500);

  digitalWrite(LED_GPIO, LOW);
  Serial.println("GPIO 2: LOW (0V)");
  delay(500);
}
`,
  },
  {
    id: "esp32-pwm-adc",
    board: "esp32-devkit",
    title: "PWM & ADC 12-bit (GPIO 18 & 32)",
    description: "Membaca ADC 12-bit (0–4095) dari GPIO 32 dan mengatur PWM LEDC pada GPIO 18~.",
    code: `// Pembacaan ADC 12-bit (GPIO 32) & PWM LEDC (GPIO 18~)
const int ADC_PIN = 32;
const int PWM_PIN = 18;

void setup() {
  Serial.begin(115200);
  ledcAttach(PWM_PIN, 5000, 8);
  Serial.println("ESP32 ADC 12-bit -> PWM LEDC aktif.");
}

void loop() {
  int rawAdc = analogRead(ADC_PIN);
  float volt = rawAdc * (3.3 / 4095.0);
  int duty8Bit = map(rawAdc, 0, 4095, 0, 255);

  ledcWrite(PWM_PIN, duty8Bit);

  Serial.print("ADC GPIO32=");
  Serial.print(rawAdc);
  Serial.print(" (");
  Serial.print(volt);
  Serial.print(" V) -> PWM D18~=");
  Serial.println(duty8Bit);

  delay(350);
}
`,
  },
  {
    id: "esp32-wifi-serial",
    board: "esp32-devkit",
    title: "Simulasi Serial & Status WiFi",
    description: "Menghubungkan simulasi WiFi ESP32 dan menerima perintah Serial untuk GPIO 2.",
    code: `// Simulasi WiFi & Serial Interaktif pada ESP32 DevKit V1
#include <WiFi.h>

const int LED_PIN = 2;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(115200);
  Serial.println("Menghubungkan ESP32 ke WiFi RakitIn-Lab...");

  WiFi.begin("RakitIn-Lab", "12345678");
  while (WiFi.status() != WL_CONNECTED) {
    delay(200);
    Serial.print(".");
  }

  Serial.println("");
  Serial.print("WiFi Terhubung! IP Lokal: ");
  Serial.println(WiFi.localIP());
  Serial.println("Kirim '1' atau '0' di Serial Monitor untuk kontrol GPIO 2.");
}

void loop() {
  if (Serial.available() > 0) {
    char cmd = Serial.read();
    if (cmd == '1') {
      digitalWrite(LED_PIN, HIGH);
      Serial.println("[WiFi+Serial] GPIO 2 -> ON");
    } else if (cmd == '0') {
      digitalWrite(LED_PIN, LOW);
      Serial.println("[WiFi+Serial] GPIO 2 -> OFF");
    }
  }
  delay(80);
}
`,
  },
];

export function getTemplatesForBoard(board: McuBoardType): McuCodeTemplate[] {
  return MCU_CODE_TEMPLATES.filter((t) => t.board === board);
}

export function getDefaultTemplate(board: McuBoardType): McuCodeTemplate {
  return getTemplatesForBoard(board)[0];
}
