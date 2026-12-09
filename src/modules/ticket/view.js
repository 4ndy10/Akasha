export function formatTicketForDiscord(ticket) {
  const localFmt = new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(ticket.issuedAtUtc));

  const lines = [
    '```',
    'TERMINAL AKASHA — TICKET DE CIERRE',
    `Código verificable: ${ticket.code}`,
    `Usuario: ${ticket.usuario} (${ticket.faccion})`,
    `Fecha UTC: ${ticket.issuedAtUtc}`,
    `Fecha local: ${localFmt}`,
    `Sospechoso señalado: ${ticket.suspectLabel}`,
    `Asociaciones: ${ticket.nodeLabels.join(', ')}`,
  ];
  if (ticket.justification) {
    lines.push(`Justificación: ${ticket.justification}`);
  }
  lines.push('```');
  return lines.join('\n');
}

export function renderTicketPanel(container, { caseState, savedTicket, onSubmitClose, onTicketIssued }) {
  let cooldownLeft = caseState.closureMeta?.cooldownRemainingSeconds || 0;
  let timerId = null;

  function render() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }

    if (savedTicket) {
      const localFmt = new Intl.DateTimeFormat('es-MX', {
        dateStyle: 'medium',
        timeStyle: 'medium',
      }).format(new Date(savedTicket.issuedAtUtc));

      container.innerHTML = `
        <article class="ticket-card" aria-label="Ticket de cierre emitido">
          <header class="ticket-head">
            <div class="ticket-head-text">
              <span class="ticket-kicker">Registro verificado del taller</span>
              <h3>Ticket de cierre emitido</h3>
            </div>
            <img
              src="/assets/texturas/emblema-akasha.webp"
              alt=""
              width="38"
              height="38"
              loading="lazy"
              class="ticket-emblem"
              aria-hidden="true"
            />
          </header>
          <dl class="ticket-meta">
            <div><dt>Código verificable</dt><dd class="mono ticket-code" translate="no">${escapeHtml(savedTicket.code)}</dd></div>
            <div><dt>Cuenta</dt><dd translate="no">${escapeHtml(savedTicket.usuario)} (${escapeHtml(savedTicket.faccion)})</dd></div>
            <div><dt>Fecha UTC</dt><dd class="mono">${escapeHtml(savedTicket.issuedAtUtc)}</dd></div>
            <div><dt>Hora local</dt><dd class="mono">${escapeHtml(localFmt)}</dd></div>
            <div><dt>Sospechoso</dt><dd>${escapeHtml(savedTicket.suspectLabel)}</dd></div>
            <div><dt>Asociaciones</dt><dd>${escapeHtml((savedTicket.nodeLabels || []).join(', '))}</dd></div>
            ${
              savedTicket.justification
                ? `<div><dt>Justificación</dt><dd>${escapeHtml(savedTicket.justification)}</dd></div>`
                : ''
            }
          </dl>
          <div class="ticket-actions">
            <button type="button" class="btn-primary" data-action="copy-ticket">Copiar texto para Discord</button>
          </div>
          <p class="inline-note" data-role="ticket-status" aria-live="polite"></p>
        </article>
      `;

      const copyBtn = container.querySelector('[data-action="copy-ticket"]');
      const statusEl = container.querySelector('[data-role="ticket-status"]');
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(formatTicketForDiscord(savedTicket));
          statusEl.textContent = 'Ticket copiado. Ya puedes pegarlo en Discord.';
          statusEl.className = 'inline-note';
        } catch {
          statusEl.textContent = 'No se pudo copiar automáticamente; copia el código manualmente.';
          statusEl.className = 'inline-note is-warn';
        }
      });
      return;
    }

    if (!caseState.allUnlocked) {
      container.innerHTML = `
        <div class="closure-locked">
          <h3>Cierre del caso bloqueado</h3>
          <p class="muted">
            Completa todas las subfases (${caseState.unlockedSubphases.length} de ${caseState.totalSubphases} abiertas) para habilitar el formulario de resolución y emitir el ticket.
          </p>
        </div>
      `;
      return;
    }

    const reqCount = caseState.closureMeta?.requiredNodeCount || 2;
    container.innerHTML = `
      <form class="closure-form" novalidate>
        <h3>Emitir ticket de cierre</h3>
        <p class="muted">
          Selecciona el sospechoso y las evidencias u objetos que sostienen tu resolución (se requieren ${reqCount} asociaciones). La justificación breve queda en el ticket sin calificarse por palabras clave.
        </p>

        <div class="field">
          <label for="closure-suspect">Sospechoso principal</label>
          <select id="closure-suspect" name="suspectId" required>
            <option value="">Selecciona una ficha…</option>
            ${caseState.sospechosos
              .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nombre)} (${escapeHtml(s.area)})</option>`)
              .join('')}
          </select>
        </div>

        <fieldset class="field checkbox-group">
          <legend>Evidencias y objetos obligatorios</legend>
          ${caseState.evidencias
            .map(
              (ev) => `
                <label class="check-row">
                  <input type="checkbox" name="nodeIds" value="${escapeHtml(ev.id)}" />
                  <span>${escapeHtml(ev.titulo)}</span>
                </label>
              `,
            )
            .join('')}
        </fieldset>

        <div class="field">
          <label for="closure-justification">Justificación breve (opcional)</label>
          <textarea id="closure-justification" name="justification" rows="3" maxlength="400" placeholder="Resume brevemente cómo conectaste las pistas…"></textarea>
        </div>

        <div class="closure-actions">
          <button type="submit" class="btn-primary" data-role="submit-close" ${cooldownLeft > 0 ? 'disabled' : ''}>
            ${cooldownLeft > 0 ? `Espera ${cooldownLeft} s…` : 'Validar cierre y emitir ticket'}
          </button>
        </div>
        <p class="inline-note" data-role="closure-feedback" aria-live="polite"></p>
      </form>
    `;

    const form = container.querySelector('.closure-form');
    const submitBtn = container.querySelector('[data-role="submit-close"]');
    const feedback = container.querySelector('[data-role="closure-feedback"]');

    function startCooldown(seconds) {
      cooldownLeft = seconds;
      if (timerId) clearInterval(timerId);
      const tick = () => {
        if (cooldownLeft <= 0) {
          clearInterval(timerId);
          timerId = null;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Validar cierre y emitir ticket';
        } else {
          submitBtn.disabled = true;
          submitBtn.textContent = `Espera ${cooldownLeft} s…`;
          cooldownLeft -= 1;
        }
      };
      tick();
      timerId = setInterval(tick, 1000);
    }

    if (cooldownLeft > 0) startCooldown(cooldownLeft);

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (cooldownLeft > 0) return;

      const suspectId = form.elements.suspectId.value;
      const nodeIds = [...form.querySelectorAll('input[name="nodeIds"]:checked')].map((i) => i.value);
      const justification = form.elements.justification.value.trim();

      if (!suspectId || nodeIds.length === 0) {
        feedback.textContent = 'Selecciona un sospechoso y al menos una evidencia u objeto.';
        feedback.className = 'inline-note is-error';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Validando cierre…';
      feedback.textContent = '';

      const result = await onSubmitClose({ suspectId, nodeIds, justification });
      if (result.ok && result.ticket) {
        savedTicket = result.ticket;
        onTicketIssued(result.ticket);
        render();
      } else {
        feedback.textContent = result.error || 'No se pudo validar el cierre.';
        feedback.className = 'inline-note is-error';
        if (result.retryAfterSeconds > 0) {
          startCooldown(result.retryAfterSeconds);
        } else {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Validar cierre y emitir ticket';
        }
      }
    });
  }

  render();
  return () => {
    if (timerId) clearInterval(timerId);
  };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
