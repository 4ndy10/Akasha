import {
  caesarAllShifts,
  decodeBase64,
  decodeBinary,
  decodeBraille,
  decodeMorse,
  dotsToBrailleChar,
  encodeBase64,
  encodeBinary,
  encodeBraille,
  encodeMorse,
  shiftCaesar,
} from './codec.js';

const METHODS = [
  { id: 'base64', label: 'Base64', placeholder: 'Pega texto Base64…' },
  { id: 'caesar', label: 'César', placeholder: 'Escribe el texto cifrado con desplazamiento A–Z…' },
  { id: 'morse', label: 'Morse', placeholder: 'Usa puntos, guiones, espacio entre letras y / entre palabras…' },
  { id: 'binary', label: 'Binario', placeholder: 'Pega bloques de 8 bits, por ejemplo 01000001 01001011…' },
  { id: 'braille', label: 'Braille', placeholder: 'Pega caracteres Braille Unicode o usa la rejilla de 6 puntos…' },
];

export function renderDecoder(container) {
  let method = 'base64';
  let mode = 'decode';
  let caesarShift = 3;
  let showAllShifts = false;
  let activeDots = new Set();

  container.innerHTML = `
    <div class="decoder-wrap">
      <div class="section-head">
        <h2>Decodificador del taller</h2>
        <p class="muted">Herramienta libre de apoyo. No guarda claves del caso ni valida respuestas.</p>
      </div>

      <div class="decoder-methods" role="group" aria-label="Método de decodificación">
        ${METHODS.map(
          (m) => `<button type="button" class="chip-btn" data-method="${m.id}" aria-pressed="${m.id === method}">${m.label}</button>`,
        ).join('')}
      </div>

      <div class="decoder-toolbar">
        <div class="mode-switch" role="group" aria-label="Dirección de conversión">
          <button type="button" class="chip-btn" data-mode="decode" aria-pressed="true">Decodificar</button>
          <button type="button" class="chip-btn" data-mode="encode" aria-pressed="false">Codificar</button>
        </div>

        <div class="caesar-controls" hidden>
          <label for="caesar-shift">Desplazamiento</label>
          <input id="caesar-shift" type="number" min="1" max="25" value="3" class="shift-input" />
          <button type="button" class="btn-secondary" data-action="toggle-shifts" aria-expanded="false">
            Ver los 25 desplazamientos
          </button>
        </div>
      </div>

      <div class="braille-pad" hidden>
        <div class="braille-pad-head">
          <span>Rejilla Braille de 6 puntos</span>
          <span class="braille-preview mono" aria-live="polite">⠀</span>
        </div>
        <div class="braille-grid" role="group" aria-label="Puntos de la celda Braille">
          ${[1, 4, 2, 5, 3, 6]
            .map(
              (dot) =>
                `<button type="button" class="dot-btn" data-dot="${dot}" aria-pressed="false" aria-label="Punto ${dot}">${dot}</button>`,
            )
            .join('')}
        </div>
        <div class="braille-actions">
          <button type="button" class="btn-primary" data-braille="insert">Insertar celda</button>
          <button type="button" class="btn-secondary" data-braille="space">Espacio</button>
          <button type="button" class="btn-secondary" data-braille="backspace">Borrar último</button>
          <button type="button" class="btn-secondary" data-braille="clear-dots">Limpiar puntos</button>
        </div>
      </div>

      <div class="decoder-io">
        <div class="field">
          <label for="decoder-input">Entrada</label>
          <textarea id="decoder-input" rows="4" spellcheck="false" autocomplete="off" placeholder="Pega texto Base64…"></textarea>
        </div>

        <div class="field">
          <div class="field-row">
            <label for="decoder-output">Resultado en vivo</label>
            <button type="button" class="btn-link" data-action="copy-output">Copiar resultado</button>
          </div>
          <output id="decoder-output" class="decoder-output mono" aria-live="polite"></output>
          <p class="inline-note" data-role="decoder-status" aria-live="polite"></p>
        </div>
      </div>

      <div class="shifts-table-wrap" hidden>
        <h3>Tabla rápida de desplazamientos (1 a 25)</h3>
        <ol class="shifts-list mono"></ol>
      </div>
    </div>
  `;

  const inputEl = container.querySelector('#decoder-input');
  const outputEl = container.querySelector('#decoder-output');
  const statusEl = container.querySelector('[data-role="decoder-status"]');
  const caesarControls = container.querySelector('.caesar-controls');
  const shiftInput = container.querySelector('#caesar-shift');
  const toggleShiftsBtn = container.querySelector('[data-action="toggle-shifts"]');
  const shiftsWrap = container.querySelector('.shifts-table-wrap');
  const shiftsList = container.querySelector('.shifts-list');
  const braillePad = container.querySelector('.braille-pad');
  const braillePreview = container.querySelector('.braille-preview');

  function updateBraillePreview() {
    braillePreview.textContent = dotsToBrailleChar(activeDots);
  }

  function runConversion() {
    const val = inputEl.value;
    let res;
    if (method === 'base64') {
      res = mode === 'decode' ? decodeBase64(val) : encodeBase64(val);
    } else if (method === 'caesar') {
      res = shiftCaesar(val, caesarShift, mode === 'decode');
    } else if (method === 'morse') {
      res = mode === 'decode' ? decodeMorse(val) : encodeMorse(val);
    } else if (method === 'binary') {
      res = mode === 'decode' ? decodeBinary(val) : encodeBinary(val);
    } else {
      res = mode === 'decode' ? decodeBraille(val) : encodeBraille(val);
    }

    if (!res.ok) {
      outputEl.textContent = '';
      statusEl.textContent = res.error;
      statusEl.className = 'inline-note is-error';
    } else {
      outputEl.textContent = res.output;
      statusEl.textContent = res.warning || '';
      statusEl.className = res.warning ? 'inline-note is-warn' : 'inline-note';
    }

    if (method === 'caesar' && showAllShifts && val.trim()) {
      shiftsWrap.hidden = false;
      shiftsList.innerHTML = caesarAllShifts(val)
        .map(
          (row) =>
            `<li><span class="shift-num">+${String(row.shift).padStart(2, '0')}</span> <span>${escapeHtml(row.output)}</span></li>`,
        )
        .join('');
    } else {
      shiftsWrap.hidden = true;
    }
  }

  function syncUi() {
    container.querySelectorAll('[data-method]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.method === method));
    });
    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode));
    });
    const meta = METHODS.find((m) => m.id === method);
    inputEl.placeholder = meta ? meta.placeholder : '';
    caesarControls.hidden = method !== 'caesar';
    braillePad.hidden = !(method === 'braille' && mode === 'decode');
    toggleShiftsBtn.setAttribute('aria-expanded', String(showAllShifts));
    runConversion();
  }

  container.addEventListener('click', async (ev) => {
    const methodBtn = ev.target.closest('[data-method]');
    if (methodBtn) {
      method = methodBtn.dataset.method;
      syncUi();
      return;
    }
    const modeBtn = ev.target.closest('[data-mode]');
    if (modeBtn) {
      mode = modeBtn.dataset.mode;
      syncUi();
      return;
    }
    if (ev.target.closest('[data-action="toggle-shifts"]')) {
      showAllShifts = !showAllShifts;
      syncUi();
      return;
    }
    const dotBtn = ev.target.closest('[data-dot]');
    if (dotBtn) {
      const dot = Number(dotBtn.dataset.dot);
      if (activeDots.has(dot)) activeDots.delete(dot);
      else activeDots.add(dot);
      dotBtn.setAttribute('aria-pressed', String(activeDots.has(dot)));
      updateBraillePreview();
      return;
    }
    const brailleAct = ev.target.closest('[data-braille]');
    if (brailleAct) {
      const act = brailleAct.dataset.braille;
      if (act === 'insert') {
        inputEl.value += dotsToBrailleChar(activeDots);
        activeDots.clear();
        container.querySelectorAll('[data-dot]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        updateBraillePreview();
        runConversion();
      } else if (act === 'space') {
        inputEl.value += '\u2800';
        runConversion();
      } else if (act === 'backspace') {
        inputEl.value = [...inputEl.value].slice(0, -1).join('');
        runConversion();
      } else if (act === 'clear-dots') {
        activeDots.clear();
        container.querySelectorAll('[data-dot]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        updateBraillePreview();
      }
      return;
    }
    if (ev.target.closest('[data-action="copy-output"]')) {
      const txt = outputEl.textContent || '';
      if (!txt) return;
      try {
        await navigator.clipboard.writeText(txt);
        statusEl.textContent = 'Resultado copiado al portapapeles.';
        statusEl.className = 'inline-note';
      } catch {
        statusEl.textContent = 'No se pudo copiar automáticamente; selecciona el texto manualmente.';
        statusEl.className = 'inline-note is-warn';
      }
    }
  });

  inputEl.addEventListener('input', runConversion);
  shiftInput.addEventListener('input', () => {
    const n = Number(shiftInput.value);
    if (n >= 1 && n <= 25) {
      caesarShift = n;
      runConversion();
    }
  });

  syncUi();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
