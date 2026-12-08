// Pure decoder/encoder utilities for Terminal Akasha (no case keys embedded).

export function decodeBase64(input) {
  const clean = String(input || '').replace(/\s+/g, '');
  if (!clean) return { ok: true, output: '' };
  if (!/^[A-Za-z0-9+/=_-]+$/.test(clean)) {
    return { ok: false, error: 'El texto contiene caracteres que no son Base64 válidos.' };
  }
  const normalized = clean.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  try {
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const output = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    return { ok: true, output };
  } catch {
    return { ok: false, error: 'No se pudo decodificar la cadena Base64.' };
  }
}

export function encodeBase64(input) {
  const text = String(input || '');
  if (!text) return { ok: true, output: '' };
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return { ok: true, output: btoa(bin) };
}

// 26-letter A-Z Caesar; Ñ and accented letters pass through untouched (Q8).
export function shiftCaesar(input, shift, decode = true) {
  const text = String(input || '');
  const s = ((Number(shift) % 26) + 26) % 26;
  const delta = decode ? (26 - s) % 26 : s;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      out += String.fromCharCode(((code - 65 + delta) % 26) + 65);
    } else if (code >= 97 && code <= 122) {
      out += String.fromCharCode(((code - 97 + delta) % 26) + 97);
    } else {
      out += text[i];
    }
  }
  return { ok: true, output: out };
}

export function caesarAllShifts(input) {
  const results = [];
  for (let shift = 1; shift <= 25; shift++) {
    results.push({ shift, output: shiftCaesar(input, shift, true).output });
  }
  return results;
}

const MORSE_TO_CHAR = {
  '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E',
  '..-.': 'F', '--.': 'G', '....': 'H', '..': 'I', '.---': 'J',
  '-.-': 'K', '.-..': 'L', '--': 'M', '-.': 'N', '---': 'O',
  '.--.': 'P', '--.-': 'Q', '.-.': 'R', '...': 'S', '-': 'T',
  '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X', '-.--': 'Y',
  '--..': 'Z',
  '-----': '0', '.----': '1', '..---': '2', '...--': '3', '....-': '4',
  '.....': '5', '-....': '6', '--...': '7', '---..': '8', '----.': '9',
  '.-.-.-': '.', '--..--': ',', '..--..': '?', '-.-.--': '!',
  '-....-': '-', '-..-.': '/', '.--.-.': '@', '---...': ':',
};

const CHAR_TO_MORSE = Object.fromEntries(
  Object.entries(MORSE_TO_CHAR).map(([k, v]) => [v, k]),
);

export function decodeMorse(input) {
  const raw = String(input || '').trim();
  if (!raw) return { ok: true, output: '' };
  const words = raw.split(/\s*\/\s*|\s{3,}/);
  let unknown = 0;
  const decodedWords = words.map((word) => {
    const tokens = word.trim().split(/\s+/).filter(Boolean);
    return tokens
      .map((tok) => {
        const norm = tok.replace(/[·•]/g, '.').replace(/[—–−_]/g, '-');
        if (MORSE_TO_CHAR[norm]) return MORSE_TO_CHAR[norm];
        unknown++;
        return '?';
      })
      .join('');
  });
  const output = decodedWords.join(' ');
  return unknown > 0
    ? { ok: true, output, warning: `${unknown} secuencia(s) Morse no reconocida(s) marcadas con «?».` }
    : { ok: true, output };
}

export function encodeMorse(input) {
  const raw = String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (!raw) return { ok: true, output: '' };
  const output = raw
    .split(/\s+/)
    .map((word) =>
      [...word].map((ch) => CHAR_TO_MORSE[ch] || '?').join(' '),
    )
    .join(' / ');
  return { ok: true, output };
}

export function decodeBinary(input) {
  const raw = String(input || '').trim();
  if (!raw) return { ok: true, output: '' };
  const groups = raw.includes(' ') || raw.includes('\n')
    ? raw.split(/\s+/).filter(Boolean)
    : raw.match(/.{1,8}/g) || [];
  if (groups.some((g) => !/^[01]{8}$/.test(g))) {
    return {
      ok: false,
      error: 'Usa grupos de 8 bits compuestos solo por 0 y 1 (por ejemplo, 01000001).',
    };
  }
  const bytes = Uint8Array.from(groups, (g) => parseInt(g, 2));
  const output = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  return { ok: true, output };
}

export function encodeBinary(input) {
  const text = String(input || '');
  if (!text) return { ok: true, output: '' };
  const bytes = new TextEncoder().encode(text);
  const output = [...bytes].map((b) => b.toString(2).padStart(8, '0')).join(' ');
  return { ok: true, output };
}

// Spanish Unicode Braille (U+2800..U+28FF)
const BRAILLE_TO_ES = {
  '\u2800': ' ',
  '\u2801': 'a', '\u2803': 'b', '\u2809': 'c', '\u2819': 'd', '\u2811': 'e',
  '\u280b': 'f', '\u281b': 'g', '\u2813': 'h', '\u280a': 'i', '\u281a': 'j',
  '\u2805': 'k', '\u2807': 'l', '\u280d': 'm', '\u281d': 'n', '\u2815': 'o',
  '\u280f': 'p', '\u281f': 'q', '\u2817': 'r', '\u280e': 's', '\u281e': 't',
  '\u2825': 'u', '\u2827': 'v', '\u283a': 'w', '\u282d': 'x', '\u283d': 'y',
  '\u2835': 'z',
  '\u283b': 'ñ', '\u2837': 'á', '\u282e': 'é', '\u280c': 'í', '\u282c': 'ó',
  '\u283e': 'ú', '\u2833': 'ü',
  '\u2802': ',', '\u2806': ';', '\u2812': ':', '\u2804': '.', '\u2822': '?',
  '\u2816': '!', '\u2824': '-', '\u2826': '"',
};

const BRAILLE_NUM_MAP = {
  a: '1', b: '2', c: '3', d: '4', e: '5',
  f: '6', g: '7', h: '8', i: '9', j: '0',
};

const ES_TO_BRAILLE = Object.fromEntries(
  Object.entries(BRAILLE_TO_ES).map(([k, v]) => [v, k]),
);

export function dotsToBrailleChar(dots) {
  let mask = 0;
  for (const d of dots) {
    if (d >= 1 && d <= 6) mask |= 1 << (d - 1);
  }
  return String.fromCharCode(0x2800 + mask);
}

export function decodeBraille(input) {
  const raw = String(input || '');
  if (!raw) return { ok: true, output: '' };
  let out = '';
  let upperNext = false;
  let numberMode = false;

  for (const ch of raw) {
    if (ch === '\n' || ch === '\r' || ch === ' ' || ch === '\u2800') {
      out += ch === '\u2800' ? ' ' : ch;
      upperNext = false;
      numberMode = false;
      continue;
    }
    if (ch === '\u2828') {
      upperNext = true;
      continue;
    }
    if (ch === '\u283c') {
      numberMode = true;
      continue;
    }
    const mapped = BRAILLE_TO_ES[ch];
    if (!mapped) {
      out += '?';
      upperNext = false;
      numberMode = false;
      continue;
    }
    if (numberMode && BRAILLE_NUM_MAP[mapped]) {
      out += BRAILLE_NUM_MAP[mapped];
      continue;
    }
    numberMode = false;
    out += upperNext ? mapped.toUpperCase() : mapped;
    upperNext = false;
  }
  return { ok: true, output: out };
}

export function encodeBraille(input) {
  const raw = String(input || '');
  if (!raw) return { ok: true, output: '' };
  const digitToLetter = Object.fromEntries(
    Object.entries(BRAILLE_NUM_MAP).map(([l, d]) => [d, l]),
  );
  let out = '';
  let inNumber = false;
  for (const ch of raw) {
    if (ch === ' ' || ch === '\n') {
      out += ch === ' ' ? '\u2800' : ch;
      inNumber = false;
      continue;
    }
    if (digitToLetter[ch]) {
      if (!inNumber) {
        out += '\u283c';
        inNumber = true;
      }
      out += ES_TO_BRAILLE[digitToLetter[ch]] || '?';
      continue;
    }
    inNumber = false;
    const lower = ch.toLowerCase();
    const isUpper = ch !== lower && ES_TO_BRAILLE[lower];
    if (isUpper) out += '\u2828';
    out += ES_TO_BRAILLE[lower] || '?';
  }
  return { ok: true, output: out };
}
