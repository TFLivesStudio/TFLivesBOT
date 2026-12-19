(() => {
  const state = {
    channels: [],
    roles: [],
    settings: {}
  };

  function el(id) { return document.getElementById(id); }

  function toast(msg, type = 'success') {
    const node = el('toast');
    node.textContent = msg;
    node.className = `toast ${type}`;
    setTimeout(() => node.classList.add('hidden'), 3200);
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatUptime(sec) {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${sec % 60}s`;
  }

  function fillSelect(selectEl, items, selectedValue, placeholder = '— Sin configurar —') {
    const options = [`<option value="">${escapeHtml(placeholder)}</option>`];
    for (const item of items) {
      const sel = item.id === selectedValue ? ' selected' : '';
      options.push(`<option value="${escapeHtml(item.id)}"${sel}>${escapeHtml(item.name)}</option>`);
    }
    selectEl.innerHTML = options.join('');
  }

  function initTabs() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        el(`tab-${tab}`).classList.add('active');
      });
    });
  }

  async function loadStatus() {
    const data = await api('/api/status');
    state.channels = data.channels || [];
    state.roles = data.roles || [];

    const cards = [
      { label: 'Estado del Bot', value: data.online ? '🟢 Online' : '🔴 Offline' },
      { label: 'Latencia WS', value: `${data.pingMs >= 0 ? data.pingMs : 0} ms` },
      { label: 'RAM (RSS)', value: `${data.memory.rssMb} MB` },
      { label: 'Heap JS', value: `${data.memory.heapUsedMb} MB` },
      { label: 'Uptime', value: formatUptime(data.uptimeSeconds) },
      { label: 'Versión', value: `v${data.version}` },
      { label: 'Miembros', value: data.guild ? data.guild.memberCount : '—' },
      { label: 'Server Boosts', value: data.guild ? `${data.guild.boostCount} (Nv. ${data.guild.boostTier})` : '—' }
    ];

    el('status-cards').innerHTML = cards
      .map(
        (c) =>
          `<div class="stat-card"><div class="stat-label">${escapeHtml(c.label)}</div><div class="stat-value">${escapeHtml(c.value)}</div></div>`
      )
      .join('');

    populateDropdowns();
  }

  function populateDropdowns() {
    const textChannels = state.channels.filter((c) => c.type === 0 || c.type === 15);
    const voiceChannels = state.channels.filter((c) => c.type === 2);
    const categories = state.channels.filter((c) => c.type === 4);
    const s = state.settings || {};

    fillSelect(el('sel-admin-role'), state.roles, s.adminRoleId);
    fillSelect(el('sel-ticket-role'), state.roles, s.ticketRoleId);
    fillSelect(el('sel-general-log'), textChannels, s.generalLogChannelId);
    fillSelect(el('sel-ticket-log'), textChannels, s.ticketLogChannelId);
    fillSelect(el('sel-ticket-category'), categories, s.ticketCategoryId);
    fillSelect(el('sel-boost-channel'), textChannels, s.boostChannelId);
    fillSelect(el('sel-jtc-channel'), voiceChannels, s.jtcChannelId);
    fillSelect(el('sel-jtc-category'), categories, s.jtcCategoryId);
    fillSelect(el('level-role-select'), state.roles, '', 'Selecciona un rol');
    fillSelect(el('ctx-channel-id'), textChannels, '', 'Selecciona un canal o foro');
  }

  async function loadModules() {
    const { modules } = await api('/api/modules');
    el('modules-list').innerHTML = modules
      .map(
        (m) => `
      <div class="module-card">
        <div>
          <div class="module-head">
            <span class="module-title">${escapeHtml(m.name)}</span>
            <label class="switch">
              <input type="checkbox" data-module-key="${escapeHtml(m.key)}" ${m.enabled ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
          </div>
          <p class="module-desc">${escapeHtml(m.description)}</p>
        </div>
        <div class="row-meta">Clave: <code>${escapeHtml(m.key)}</code> • Por defecto: ${m.defaultEnabled ? 'Activo' : 'Inactivo'}</div>
      </div>`
      )
      .join('');

    el('modules-list').querySelectorAll('input[data-module-key]').forEach((input) => {
      input.addEventListener('change', async () => {
        const key = input.dataset.moduleKey;
        try {
          await api(`/api/modules/${encodeURIComponent(key)}`, {
            method: 'PATCH',
            body: JSON.stringify({ enabled: input.checked })
          });
          toast(`Módulo ${key} ${input.checked ? 'activado' : 'desactivado'}.`);
        } catch (err) {
          input.checked = !input.checked;
          toast(err.message, 'error');
        }
      });
    });
  }

  async function loadSettings() {
    const { settings } = await api('/api/settings');
    state.settings = settings || {};
    el('sel-default-lang').value = state.settings.defaultLanguage || 'es';
    el('boost-use-embed').checked = Boolean(state.settings.boostUseEmbed);
    el('boost-title').value = state.settings.boostEmbedTitle || '';
    el('boost-desc').value = state.settings.boostEmbedDescription || '';
    el('boost-text').value = state.settings.boostMessageText || '';
    populateDropdowns();
  }

  function renderWhitelist(domains) {
    if (!domains.length) {
      el('whitelist-tags').innerHTML = '<span class="muted">No hay dominios permitidos.</span>';
      return;
    }
    el('whitelist-tags').innerHTML = domains
      .map(
        (d) =>
          `<span class="tag"><span>${escapeHtml(d)}</span><button type="button" data-del-domain="${escapeHtml(d)}" title="Eliminar">×</button></span>`
      )
      .join('');

    el('whitelist-tags').querySelectorAll('button[data-del-domain]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const data = await api(`/api/automod/whitelist/${encodeURIComponent(btn.dataset.delDomain)}`, {
            method: 'DELETE'
          });
          renderWhitelist(data.domains);
          toast('Dominio eliminado de la whitelist.');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function loadWhitelist() {
    const data = await api('/api/automod/whitelist');
    renderWhitelist(data.domains);
  }

  function roleName(id) {
    return state.roles.find((r) => r.id === id)?.name || id;
  }

  function channelName(id) {
    return state.channels.find((c) => c.id === id)?.name || id;
  }

  function renderLevelRoles(rewards) {
    if (!rewards.length) {
      el('level-roles-list').innerHTML = '<span class="muted">No hay metas de nivel configuradas.</span>';
      return;
    }
    el('level-roles-list').innerHTML = rewards
      .map(
        (r) => `
      <div class="list-row">
        <div>
          <strong>Nivel ${r.level}</strong> → @${escapeHtml(roleName(r.roleId))}
          <div class="row-meta">ID Rol: ${escapeHtml(r.roleId)}</div>
        </div>
        <button class="btn btn-danger" type="button" data-del-level="${r.level}">Eliminar</button>
      </div>`
      )
      .join('');

    el('level-roles-list').querySelectorAll('button[data-del-level]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const data = await api(`/api/levels/roles/${btn.dataset.delLevel}`, { method: 'DELETE' });
          renderLevelRoles(data.rewards);
          toast('Meta eliminada.');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function loadLevelRoles() {
    const data = await api('/api/levels/roles');
    renderLevelRoles(data.rewards);
  }

  async function loadResponses() {
    const { responses } = await api('/api/nori/responses');
    if (!responses.length) {
      el('responses-list').innerHTML = '<span class="muted">No hay respuestas modulares registradas.</span>';
      return;
    }
    el('responses-list').innerHTML = responses
      .map(
        (r) => `
      <div class="list-row">
        <div>
          <strong>[${escapeHtml(r.category)}]</strong> Prioridad ${r.priority} — <code>${escapeHtml((r.triggerKeywords || []).join(', '))}</code>
          <div class="row-meta"><strong>ES:</strong> ${escapeHtml(r.responseEs)}</div>
          <div class="row-meta"><strong>EN:</strong> ${escapeHtml(r.responseEn)}</div>
        </div>
        <button class="btn btn-danger" type="button" data-del-resp="${r.id}">Eliminar</button>
      </div>`
      )
      .join('');

    el('responses-list').querySelectorAll('button[data-del-resp]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/nori/responses/${btn.dataset.delResp}`, { method: 'DELETE' });
          await loadResponses();
          toast('Respuesta eliminada.');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  async function loadContexts() {
    const { contexts } = await api('/api/nori/contexts');
    if (!contexts.length) {
      el('contexts-list').innerHTML = '<span class="muted">Aún no hay contextos personalizados por canal.</span>';
      return;
    }
    el('contexts-list').innerHTML = contexts
      .map(
        (c) => `
      <div class="list-row">
        <div>
          <strong>#${escapeHtml(channelName(c.channelId))}</strong> — ${escapeHtml(c.label)}
          <div class="row-meta">${escapeHtml(c.description || 'Sin descripción')}</div>
          <div class="row-meta"><strong>Reglas:</strong> ${escapeHtml(c.customRules || 'Ninguna')} • Auto-respuesta: ${c.allowAutoReply ? 'Sí' : 'No'}</div>
        </div>
        <button class="btn btn-danger" type="button" data-del-ctx="${escapeHtml(c.channelId)}">Eliminar</button>
      </div>`
      )
      .join('');

    el('contexts-list').querySelectorAll('button[data-del-ctx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/nori/contexts/${encodeURIComponent(btn.dataset.delCtx)}`, { method: 'DELETE' });
          await loadContexts();
          toast('Contexto eliminado.');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function bindForms() {
    el('btn-refresh-status').addEventListener('click', () => loadStatus().then(() => toast('Estado actualizado.')));

    const doLogout = async () => {
      await fetch('/auth/logout', { method: 'POST' });
      window.location.href = '/';
    };
    el('btn-logout').addEventListener('click', doLogout);
    el('btn-logout-unauth').addEventListener('click', doLogout);

    el('settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      try {
        const data = await api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
        state.settings = data.settings;
        toast('Configuración de canales y roles guardada.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    el('whitelist-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = el('whitelist-input');
      try {
        const data = await api('/api/automod/whitelist', {
          method: 'POST',
          body: JSON.stringify({ domain: input.value })
        });
        input.value = '';
        renderWhitelist(data.domains);
        toast('Dominio añadido a la whitelist.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    el('level-role-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const data = await api('/api/levels/roles', {
          method: 'PUT',
          body: JSON.stringify({
            level: Number(el('level-input').value),
            roleId: el('level-role-select').value
          })
        });
        el('level-input').value = '';
        renderLevelRoles(data.rewards);
        toast('Meta de nivel guardada.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    el('boost-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/api/settings', {
          method: 'PUT',
          body: JSON.stringify({
            boostUseEmbed: el('boost-use-embed').checked,
            boostEmbedTitle: el('boost-title').value,
            boostEmbedDescription: el('boost-desc').value,
            boostMessageText: el('boost-text').value
          })
        });
        toast('Mensaje de Server Boost guardado.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    el('response-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const triggerKeywords = el('resp-keywords')
        .value.split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      try {
        await api('/api/nori/responses', {
          method: 'POST',
          body: JSON.stringify({
            category: el('resp-category').value,
            priority: Number(el('resp-priority').value || 10),
            triggerKeywords,
            responseEs: el('resp-es').value,
            responseEn: el('resp-en').value,
            enabled: true
          })
        });
        e.target.reset();
        el('resp-priority').value = '15';
        await loadResponses();
        toast('Respuesta modular añadida.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    el('context-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const channelId = el('ctx-channel-id').value;
      try {
        await api(`/api/nori/contexts/${encodeURIComponent(channelId)}`, {
          method: 'PUT',
          body: JSON.stringify({
            label: el('ctx-label').value,
            description: el('ctx-description').value,
            customRules: el('ctx-rules').value,
            allowAutoReply: el('ctx-autoreply').checked
          })
        });
        await loadContexts();
        toast('Contexto de canal guardado.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  async function boot() {
    initTabs();
    bindForms();
    try {
      const me = await api('/api/me');
      if (!me.authenticated) {
        el('login-view').classList.remove('hidden');
        const params = new URLSearchParams(window.location.search);
        if (params.get('error')) {
          const errBox = el('login-error');
          errBox.textContent = 'No se pudo completar el inicio de sesión con Discord. Verifica tu Redirect URI.';
          errBox.classList.remove('hidden');
        }
        return;
      }
      if (!me.authorized) {
        el('login-view').classList.remove('hidden');
        const errBox = el('login-error');
        errBox.textContent = `Hola ${me.user.username}, no tienes permisos para administrar este servidor (requiere ser Dueño o tener el rol Admin).`;
        errBox.classList.remove('hidden');
        el('btn-logout-unauth').classList.remove('hidden');
        return;
      }

      el('user-name').textContent = me.user.globalName || me.user.username;
      el('guild-name').textContent = me.guildName || 'TFLives';
      el('app-view').classList.remove('hidden');

      await loadSettings();
      await loadStatus();
      await Promise.all([loadModules(), loadWhitelist(), loadLevelRoles(), loadResponses(), loadContexts()]);
    } catch (err) {
      el('login-view').classList.remove('hidden');
      const errBox = el('login-error');
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  }

  boot();
})();
