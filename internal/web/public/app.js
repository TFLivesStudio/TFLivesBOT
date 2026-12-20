(() => {
  const state = {
    channels: [],
    roles: [],
    settings: {},
    modules: [],
    responses: [],
    badwords: [],
    user: null,
    guildName: 'TFLives'
  };

  function el(id) { return document.getElementById(id); }

  function toast(msg, type = 'success') {
    const node = el('toast');
    node.textContent = msg;
    node.className = `toast ${type}`;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => node.classList.add('hidden'), 3400);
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

  function formatDateShort(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toISOString().replace('T', ' ').slice(0, 16);
  }

  function fillSelect(selectEl, items, selectedValue, placeholder = '— Sin configurar —') {
    if (!selectEl) return;
    const options = [`<option value="">${escapeHtml(placeholder)}</option>`];
    for (const item of items) {
      const sel = item.id === selectedValue ? ' selected' : '';
      options.push(`<option value="${escapeHtml(item.id)}"${sel}>${escapeHtml(item.name)}</option>`);
    }
    selectEl.innerHTML = options.join('');
  }

  function switchTab(tab) {
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
  }

  function initTabs() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.jumpTab));
    });
  }

  function roleName(id) { return state.roles.find((r) => r.id === id)?.name || id; }
  function channelName(id) { return state.channels.find((c) => c.id === id)?.name || id; }

  function renderMarkdownPreview(md) {
    const lines = escapeHtml(md || '').split('\n');
    const out = [];
    let inList = false;
    for (const rawLine of lines) {
      const line = rawLine
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>');
      if (line.startsWith('## ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h2>${line.slice(3)}</h2>`);
      } else if (line.startsWith('# ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h2>${line.slice(2)}</h2>`);
      } else if (line.trim().startsWith('- ')) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push(`<li>${line.trim().slice(2)}</li>`);
      } else if (!line.trim()) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push('');
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<p style="margin:4px 0">${line}</p>`);
      }
    }
    if (inList) out.push('</ul>');
    return out.join('\n');
  }

  function updateRulesPreview() {
    el('rules-preview-title').textContent = el('rules-title-input').value || 'REGLAS OFICIALES';
    el('rules-preview-body').innerHTML = renderMarkdownPreview(el('rules-markdown-input').value);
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
    fillSelect(el('sel-welcome-channel'), textChannels, s.welcomeChannelId);
    fillSelect(el('sel-boost-channel'), textChannels, s.boostChannelId);
    fillSelect(el('sel-rules-channel'), textChannels, s.rulesChannelId);
    fillSelect(el('rules-channel-select'), textChannels, s.rulesChannelId);
    fillSelect(el('ticket-panel-channel'), textChannels, '', 'Selecciona canal para publicar panel');
    fillSelect(el('sel-levelup-channel'), textChannels, s.levelUpChannelId, '— Mismo canal del mensaje —');
    fillSelect(el('sel-ticket-category'), categories, s.ticketCategoryId);
    fillSelect(el('sel-jtc-channel'), voiceChannels, s.jtcChannelId);
    fillSelect(el('sel-jtc-category'), categories, s.jtcCategoryId);
    fillSelect(el('level-role-select'), state.roles, '', 'Selecciona un rol');
    fillSelect(el('ctx-channel-id'), textChannels, '', 'Selecciona un canal o foro');
    fillSelect(el('sim-channel'), textChannels, '', 'Sin contexto de canal');
  }

  async function loadStatus() {
    const data = await api('/api/status');
    state.channels = data.channels || [];
    state.roles = data.roles || [];

    const cards = [
      { label: 'Estado del Bot', value: data.online ? '🟢 Online' : '🔴 Offline' },
      { label: 'Latencia WS', value: `${data.pingMs >= 0 ? data.pingMs : 0} ms` },
      { label: 'RAM (RSS)', value: `${data.memory.rssMb} MB` },
      { label: 'Heap Go', value: `${data.memory.heapUsedMb} MB` },
      { label: 'Uptime', value: formatUptime(data.uptimeSeconds) },
      { label: 'Versión', value: `v${data.version}` },
      { label: 'Miembros', value: data.guild ? data.guild.memberCount : '—' },
      { label: 'Server Boosts', value: data.guild ? `${data.guild.boostCount} (Nv. ${data.guild.boostTier})` : '—' }
    ];

    el('status-cards').innerHTML = cards
      .map((c) => `<div class="stat-card"><div class="stat-label">${escapeHtml(c.label)}</div><div class="stat-value">${escapeHtml(c.value)}</div></div>`)
      .join('');

    populateDropdowns();
  }

  async function loadModules() {
    const { modules } = await api('/api/modules');
    state.modules = modules || [];

    el('modules-list').innerHTML = state.modules
      .map(
        (m) => `
      <div class="module-card">
        <div>
          <div class="module-head">
            <span class="module-title">${escapeHtml(m.name)}</span>
            <label class="switch" title="${m.alwaysActive ? 'Este módulo siempre está activo' : 'Activar/desactivar'}">
              <input type="checkbox" data-module-key="${escapeHtml(m.key)}" ${m.enabled ? 'checked' : ''} ${m.alwaysActive ? 'disabled' : ''} />
              <span class="slider"></span>
            </label>
          </div>
          <p class="module-desc">${escapeHtml(m.description)}</p>
        </div>
        <div class="row-meta">
          ${m.alwaysActive ? '<span class="pill-locked">SIEMPRE ACTIVO</span>' : ''}
          Clave: <code>${escapeHtml(m.key)}</code>
        </div>
      </div>`
      )
      .join('');

    el('modules-list').querySelectorAll('input[data-module-key]').forEach((input) => {
      if (input.disabled) return;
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

    // Sincronizar formularios de configuración por módulo
    const jtc = state.modules.find((m) => m.key === 'joinToCreate')?.config || {};
    el('jtc-default-limit').value = jtc.defaultUserLimit ?? 5;
    el('jtc-name-template').value = jtc.channelNameTemplate || 'Sala de {user}';

    const am = state.modules.find((m) => m.key === 'automod')?.config || {};
    el('am-invites').checked = am.blockInvites !== false;
    el('am-links').checked = am.blockLinks !== false;
    el('am-mentions').value = am.maxMentions ?? 5;
    el('am-spam-max').value = am.spamMaxMessages ?? 5;
    el('am-comp-action').value = am.compromisedAction || 'timeout';
    state.badwords = Array.isArray(am.bannedWords) ? [...am.bannedWords] : [];
    renderBadwords();

    const mod = state.modules.find((m) => m.key === 'moderation')?.config || {};
    el('mod-warn-window').value = mod.warnWindowDays ?? 7;

    const lvl = state.modules.find((m) => m.key === 'levels')?.config || {};
    el('lvl-min-xp').value = lvl.minXp ?? 15;
    el('lvl-max-xp').value = lvl.maxXp ?? 25;
    el('lvl-cooldown').value = lvl.cooldownSeconds ?? 60;
  }

  async function loadSettings() {
    const { settings } = await api('/api/settings');
    state.settings = settings || {};
    el('sel-default-lang').value = state.settings.defaultLanguage || 'es';
    el('chk-levelup-enabled').checked = state.settings.levelUpMessagesEnabled !== false;
    el('rules-title-input').value = state.settings.rulesTitle || '';
    el('rules-markdown-input').value = state.settings.rulesMarkdown || '';
    updateRulesPreview();
    populateDropdowns();
  }

  function resolveBrowserFontStack(fonts, id) {
    const match = fonts.find((f) => f.id === id || f.label === id);
    if (match && match.stack) return match.stack;
    return "'Liberation Sans', 'DejaVu Sans', 'Segoe UI', Arial, sans-serif";
  }

  // --- Editor Visual Drag-and-Drop de Tarjetas PNG (Welcome y Boost) ---
  async function mountCardEditor(kind, mountId) {
    const mount = el(mountId);
    const data = await api(`/api/cards/${kind}`);
    const cfg = data.config;
    const originalSnapshot = JSON.parse(JSON.stringify(cfg));
    const fonts = data.fonts || [{ id: 'moderna', label: 'Moderna Sans', stack: 'sans-serif' }];
    const presets = data.presets || {};
    const layouts = data.layouts || {};
    const msgField = kind === 'welcome' ? 'welcomeMessageText' : 'boostMessageText';
    const msgDefault = kind === 'welcome'
      ? '¡Bienvenido/a {user} a **{server}**! Ahora somos **{memberCount}** miembros. 💙'
      : '¡Muchas gracias {user} por boostear **{server}**! Ahora sumamos **{boostCount} boosts** (Nivel {boostTier}). 💙🚀';

    let selectedLayer = 'avatar';
    let bgImageObj = null;
    let avatarImageObj = null;
    const uid = (name) => `${kind}-${name}`;

    mount.innerHTML = `
      <div class="card">
        <div class="canvas-stage-wrap">
          <canvas id="${uid('canvas')}" class="card-canvas" width="${cfg.width}" height="${cfg.height}"></canvas>
          <div class="canvas-hint">🖱️ Haz clic y arrastra el <strong>avatar</strong> o cualquier <strong>texto</strong> directamente sobre la imagen.</div>
        </div>

        <div class="layout-chips">
          ${Object.entries(layouts).map(([k, v]) => `<button type="button" class="layer-btn" data-layout="${escapeHtml(k)}">📐 ${escapeHtml(v.label)}</button>`).join('')}
        </div>

        <div class="form-grid">
          <label>Fondo preset
            <select id="${uid('preset')}">
              ${Object.entries(presets).map(([k, v]) => `<option value="${escapeHtml(k)}" ${cfg.backgroundPreset === k ? 'selected' : ''}>${escapeHtml(v.label)}</option>`).join('')}
            </select>
          </label>
          <label>Estilo de fuente
            <select id="${uid('font')}">
              ${fonts.map((f) => `<option value="${escapeHtml(f.id)}" ${cfg.fontFamily === f.id ? 'selected' : ''}>${escapeHtml(f.label)}</option>`).join('')}
            </select>
          </label>
          <label>Oscuridad de capa (0–0.85)
            <input type="number" id="${uid('overlay')}" min="0" max="0.85" step="0.05" value="${cfg.overlayOpacity}" />
          </label>
          <label>Color del borde
            <input type="color" id="${uid('border')}" value="${cfg.borderColor}" />
          </label>
        </div>

        <div class="form-grid" style="margin-top:12px">
          <label>URL de imagen de fondo personalizada (opcional)
            <input type="text" id="${uid('bgurl')}" value="${escapeHtml(cfg.backgroundUrl && !cfg.backgroundUrl.startsWith('data:') ? cfg.backgroundUrl : '')}" placeholder="https://..." />
          </label>
          <label>O subir imagen local (máx. ~450 KB)
            <input type="file" id="${uid('bgfile')}" accept="image/png,image/jpeg,image/webp" />
          </label>
        </div>

        <label style="margin-top:12px">Mensaje de texto que acompaña a la imagen
          <input type="text" id="${uid('msgtext')}" value="${escapeHtml(state.settings[msgField] || msgDefault)}" />
        </label>
        <div class="row-meta">Variables: <code>{user}</code>, <code>{username}</code>, <code>{displayName}</code>, <code>{server}</code>, <code>{memberCount}</code>, <code>{boostCount}</code>, <code>{boostTier}</code></div>
      </div>

      <div class="card">
        <div class="layer-tabs" id="${uid('layers')}">
          <button type="button" class="layer-btn active" data-layer="avatar">Avatar</button>
          <button type="button" class="layer-btn" data-layer="title">Título</button>
          <button type="button" class="layer-btn" data-layer="username">Nombre</button>
          <button type="button" class="layer-btn" data-layer="subtitle">Subtítulo</button>
        </div>
        <div id="${uid('layer-controls')}" class="form-grid"></div>
        <div class="btn-row" style="margin-top:16px">
          <button type="button" class="btn btn-secondary" id="${uid('reset')}">Restablecer</button>
          <button type="button" class="btn btn-secondary" id="${uid('clearbg')}">Quitar fondo custom</button>
          <button type="button" class="btn btn-secondary" id="${uid('serverpreview')}">Vista previa PNG real</button>
          <button type="button" class="btn btn-secondary" id="${uid('test')}">Enviar prueba a Discord</button>
          <button type="button" class="btn btn-primary" id="${uid('save')}">Guardar tarjeta</button>
        </div>
      </div>
    `;

    const canvas = el(uid('canvas'));
    const ctx2d = canvas.getContext('2d');

    function interpolate(tpl) {
      return String(tpl || '')
        .replace(/\{user\}/g, state.user?.globalName || state.user?.username || 'Nori')
        .replace(/\{username\}/g, state.user?.username || 'usuario')
        .replace(/\{displayName\}/g, state.user?.globalName || state.user?.username || 'Nori Fan')
        .replace(/\{server\}/g, state.guildName || 'TFLives')
        .replace(/\{memberCount\}/g, '128')
        .replace(/\{boostCount\}/g, '14')
        .replace(/\{boostTier\}/g, '3');
    }

    function loadBg(src) {
      if (!src) { bgImageObj = null; draw(); return; }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { bgImageObj = img; draw(); };
      img.onerror = () => { bgImageObj = null; draw(); };
      img.src = src;
    }

    if (state.user?.id && state.user?.avatar) {
      const av = new Image();
      av.crossOrigin = 'anonymous';
      av.onload = () => { avatarImageObj = av; draw(); };
      av.src = `https://cdn.discordapp.com/avatars/${state.user.id}/${state.user.avatar}.png?size=256`;
    }

    function draw() {
      const w = cfg.width, h = cfg.height;
      const fontStack = resolveBrowserFontStack(fonts, cfg.fontFamily);
      ctx2d.clearRect(0, 0, w, h);
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.roundRect(0, 0, w, h, 22);
      ctx2d.clip();

      if (bgImageObj) {
        const s = Math.max(w / bgImageObj.width, h / bgImageObj.height);
        const bw = bgImageObj.width * s, bh = bgImageObj.height * s;
        ctx2d.drawImage(bgImageObj, (w - bw) / 2, (h - bh) / 2, bw, bh);
      } else {
        const stops = (presets[cfg.backgroundPreset]?.stops) || ['#0d1b2a', '#1b3a5f', '#509efc'];
        const g = ctx2d.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, stops[0]); g.addColorStop(0.55, stops[1]); g.addColorStop(1, stops[2]);
        ctx2d.fillStyle = g; ctx2d.fillRect(0, 0, w, h);
      }

      if (cfg.overlayOpacity > 0) {
        ctx2d.fillStyle = `rgba(8,12,20,${cfg.overlayOpacity})`;
        ctx2d.fillRect(0, 0, w, h);
      }

      ctx2d.strokeStyle = cfg.borderColor || '#509efc';
      ctx2d.lineWidth = 6;
      ctx2d.beginPath(); ctx2d.roundRect(3, 3, w - 6, h - 6, 20); ctx2d.stroke();

      const av = cfg.avatar;
      const r = av.size / 2;
      const glow = ctx2d.createRadialGradient(av.x, av.y, r * 0.6, av.x, av.y, r + 36);
      glow.addColorStop(0, `${av.borderColor || '#509efc'}55`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx2d.fillStyle = glow;
      ctx2d.beginPath(); ctx2d.arc(av.x, av.y, r + 36, 0, Math.PI * 2); ctx2d.fill();

      ctx2d.save();
      ctx2d.beginPath(); ctx2d.arc(av.x, av.y, r + av.borderWidth, 0, Math.PI * 2);
      ctx2d.fillStyle = av.borderColor; ctx2d.fill();
      ctx2d.restore();

      ctx2d.save();
      ctx2d.beginPath(); ctx2d.arc(av.x, av.y, r, 0, Math.PI * 2); ctx2d.clip();
      if (avatarImageObj) {
        ctx2d.drawImage(avatarImageObj, av.x - r, av.y - r, r * 2, r * 2);
      } else {
        ctx2d.fillStyle = '#2b2d31'; ctx2d.fillRect(av.x - r, av.y - r, r * 2, r * 2);
        ctx2d.fillStyle = '#fff'; ctx2d.font = `700 ${Math.round(r * 0.8)}px ${fontStack}`;
        ctx2d.textAlign = 'center'; ctx2d.textBaseline = 'middle';
        ctx2d.fillText('N', av.x, av.y + 4);
      }
      ctx2d.restore();

      for (const k of ['title', 'username', 'subtitle']) {
        const t = cfg[k];
        ctx2d.save();
        ctx2d.font = `${t.bold ? '700' : '400'} ${t.fontSize}px ${fontStack}`;
        ctx2d.fillStyle = t.color;
        ctx2d.textAlign = t.align;
        ctx2d.textBaseline = 'middle';
        ctx2d.shadowColor = 'rgba(0,0,0,0.72)'; ctx2d.shadowBlur = 10; ctx2d.shadowOffsetY = 2;
        ctx2d.fillText(interpolate(t.text), t.x, t.y, w - 80);
        ctx2d.restore();
      }

      if (selectedLayer === 'avatar') {
        ctx2d.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx2d.setLineDash([6, 4]); ctx2d.lineWidth = 2;
        ctx2d.beginPath(); ctx2d.arc(av.x, av.y, r + av.borderWidth + 5, 0, Math.PI * 2); ctx2d.stroke();
      } else {
        const t = cfg[selectedLayer];
        ctx2d.strokeStyle = 'rgba(80,158,252,0.85)';
        ctx2d.setLineDash([5, 4]); ctx2d.lineWidth = 2;
        ctx2d.beginPath(); ctx2d.arc(t.x, t.y, 6, 0, Math.PI * 2); ctx2d.stroke();
      }
      ctx2d.restore();
    }

    function renderLayerControls() {
      const box = el(uid('layer-controls'));
      if (selectedLayer === 'avatar') {
        const av = cfg.avatar;
        box.innerHTML = `
          <label>Posición X <input type="number" id="${uid('lx')}" value="${Math.round(av.x)}" /></label>
          <label>Posición Y <input type="number" id="${uid('ly')}" value="${Math.round(av.y)}" /></label>
          <label>Tamaño <input type="number" id="${uid('lsize')}" min="40" max="320" value="${av.size}" /></label>
          <label>Grosor borde <input type="number" id="${uid('lbw')}" min="0" max="20" value="${av.borderWidth}" /></label>
          <label>Color borde avatar <input type="color" id="${uid('lcol')}" value="${av.borderColor}" /></label>
        `;
        el(uid('lx')).oninput = (e) => { av.x = Number(e.target.value); draw(); };
        el(uid('ly')).oninput = (e) => { av.y = Number(e.target.value); draw(); };
        el(uid('lsize')).oninput = (e) => { av.size = Number(e.target.value); draw(); };
        el(uid('lbw')).oninput = (e) => { av.borderWidth = Number(e.target.value); draw(); };
        el(uid('lcol')).oninput = (e) => { av.borderColor = e.target.value; draw(); };
      } else {
        const t = cfg[selectedLayer];
        box.innerHTML = `
          <label class="full-row">Texto (variables: {displayName}, {server}, {memberCount}, {boostCount})
            <input type="text" id="${uid('ltext')}" value="${escapeHtml(t.text)}" />
          </label>
          <label>Posición X <input type="number" id="${uid('lx')}" value="${Math.round(t.x)}" /></label>
          <label>Posición Y <input type="number" id="${uid('ly')}" value="${Math.round(t.y)}" /></label>
          <label>Tamaño fuente <input type="number" id="${uid('lfs')}" min="10" max="96" value="${t.fontSize}" /></label>
          <label>Color <input type="color" id="${uid('lcol')}" value="${t.color}" /></label>
          <label>Alineación
            <select id="${uid('lalign')}">
              <option value="left" ${t.align === 'left' ? 'selected' : ''}>Izquierda</option>
              <option value="center" ${t.align === 'center' ? 'selected' : ''}>Centro</option>
              <option value="right" ${t.align === 'right' ? 'selected' : ''}>Derecha</option>
            </select>
          </label>
          <label class="checkbox-row"><input type="checkbox" id="${uid('lbold')}" ${t.bold ? 'checked' : ''} /><span>Negrita</span></label>
        `;
        el(uid('ltext')).oninput = (e) => { t.text = e.target.value; draw(); };
        el(uid('lx')).oninput = (e) => { t.x = Number(e.target.value); draw(); };
        el(uid('ly')).oninput = (e) => { t.y = Number(e.target.value); draw(); };
        el(uid('lfs')).oninput = (e) => { t.fontSize = Number(e.target.value); draw(); };
        el(uid('lcol')).oninput = (e) => { t.color = e.target.value; draw(); };
        el(uid('lalign')).onchange = (e) => { t.align = e.target.value; draw(); };
        el(uid('lbold')).onchange = (e) => { t.bold = e.target.checked; draw(); };
      }
    }

    let dragging = false;
    function canvasPoint(ev) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((ev.clientX - rect.left) / rect.width) * cfg.width,
        y: ((ev.clientY - rect.top) / rect.height) * cfg.height
      };
    }

    function pickLayer(pt) {
      const av = cfg.avatar;
      if (Math.hypot(pt.x - av.x, pt.y - av.y) <= av.size / 2 + 10) return 'avatar';
      let best = selectedLayer;
      let bestDist = 48;
      for (const k of ['title', 'username', 'subtitle']) {
        const d = Math.abs(pt.y - cfg[k].y);
        if (d < bestDist) { bestDist = d; best = k; }
      }
      return best;
    }

    function setActiveLayer(layer) {
      selectedLayer = layer;
      el(uid('layers')).querySelectorAll('.layer-btn').forEach((b) => b.classList.toggle('active', b.dataset.layer === layer));
      renderLayerControls();
      draw();
    }

    mount.querySelectorAll('button[data-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = layouts[btn.dataset.layout];
        if (!preset) return;
        Object.assign(cfg.avatar, preset.avatar);
        Object.assign(cfg.title, preset.title);
        Object.assign(cfg.username, preset.username);
        Object.assign(cfg.subtitle, preset.subtitle);
        renderLayerControls();
        draw();
        toast(`Plantilla "${preset.label}" aplicada.`);
      });
    });

    canvas.addEventListener('pointerdown', (ev) => {
      const pt = canvasPoint(ev);
      setActiveLayer(pickLayer(pt));
      dragging = true;
      canvas.classList.add('dragging');
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      const pt = canvasPoint(ev);
      const target = cfg[selectedLayer];
      target.x = Math.max(0, Math.min(cfg.width, Math.round(pt.x)));
      target.y = Math.max(0, Math.min(cfg.height, Math.round(pt.y)));
      const lx = el(uid('lx')), ly = el(uid('ly'));
      if (lx) lx.value = target.x;
      if (ly) ly.value = target.y;
      draw();
    });
    canvas.addEventListener('pointerup', () => { dragging = false; canvas.classList.remove('dragging'); });

    el(uid('layers')).querySelectorAll('.layer-btn').forEach((btn) => {
      btn.addEventListener('click', () => setActiveLayer(btn.dataset.layer));
    });

    el(uid('preset')).onchange = (e) => { cfg.backgroundPreset = e.target.value; draw(); };
    el(uid('font')).onchange = (e) => { cfg.fontFamily = e.target.value; draw(); };
    el(uid('overlay')).oninput = (e) => { cfg.overlayOpacity = Math.max(0, Math.min(0.85, Number(e.target.value))); draw(); };
    el(uid('border')).oninput = (e) => { cfg.borderColor = e.target.value; draw(); };
    el(uid('bgurl')).onchange = (e) => { cfg.backgroundUrl = e.target.value.trim(); loadBg(cfg.backgroundUrl); };
    el(uid('clearbg')).onclick = () => { cfg.backgroundUrl = ''; el(uid('bgurl')).value = ''; el(uid('bgfile')).value = ''; loadBg(''); };
    el(uid('reset')).onclick = () => {
      Object.assign(cfg, JSON.parse(JSON.stringify(originalSnapshot)));
      el(uid('preset')).value = cfg.backgroundPreset;
      el(uid('font')).value = cfg.fontFamily;
      el(uid('overlay')).value = cfg.overlayOpacity;
      el(uid('border')).value = cfg.borderColor;
      renderLayerControls();
      loadBg(cfg.backgroundUrl);
      toast('Cambios revertidos al último guardado.');
    };

    el(uid('bgfile')).onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 460_000) {
        toast('La imagen es muy pesada. Usa una menor a 450 KB o pega una URL.', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        cfg.backgroundUrl = String(reader.result || '');
        loadBg(cfg.backgroundUrl);
        toast('Imagen de fondo cargada. Pulsa Guardar tarjeta.');
      };
      reader.readAsDataURL(file);
    };

    el(uid('serverpreview')).onclick = async () => {
      try {
        const res = await fetch(`/api/cards/${kind}/preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cfg)
        });
        if (!res.ok) throw new Error('No se pudo renderizar la vista previa PNG.');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        el('preview-modal-img').src = url;
        el('preview-modal').classList.remove('hidden');
      } catch (err) {
        toast(err.message, 'error');
      }
    };

    el(uid('save')).onclick = async () => {
      try {
        await api(`/api/cards/${kind}`, { method: 'PUT', body: JSON.stringify(cfg) });
        await api('/api/settings', { method: 'PUT', body: JSON.stringify({ [msgField]: el(uid('msgtext')).value }) });
        toast(`Tarjeta de ${kind === 'welcome' ? 'Bienvenida' : 'Boost'} guardada correctamente 💙`);
      } catch (err) { toast(err.message, 'error'); }
    };

    el(uid('test')).onclick = async () => {
      try {
        await api(`/api/cards/${kind}`, { method: 'PUT', body: JSON.stringify(cfg) });
        await api(`/api/cards/${kind}/test`, { method: 'POST' });
        toast('Vista previa enviada al canal configurado en Discord 🚀');
      } catch (err) { toast(err.message, 'error'); }
    };

    renderLayerControls();
    loadBg(cfg.backgroundUrl);
  }

  async function loadTickets() {
    const data = await api('/api/tickets');
    el('tickets-summary').textContent = `Tickets abiertos: ${data.openCount} • Últimos ${data.tickets.length} registrados`;
    if (!data.tickets.length) {
      el('tickets-table-body').innerHTML = '<tr><td colspan="6" class="muted">No hay tickets registrados aún.</td></tr>';
      return;
    }
    el('tickets-table-body').innerHTML = data.tickets
      .map(
        (t) => `<tr>
          <td><strong>#${String(t.ticketNumber).padStart(4, '0')}</strong></td>
          <td>${escapeHtml(t.category)}</td>
          <td><span class="badge ${t.status === 'open' ? 'badge-open' : 'badge-closed'}">${t.status === 'open' ? 'Abierto' : 'Cerrado'}</span></td>
          <td><code>${escapeHtml(t.creatorId)}</code></td>
          <td>${t.claimedBy ? `<code>${escapeHtml(t.claimedBy)}</code>` : '—'}</td>
          <td>${escapeHtml(formatDateShort(t.createdAt))}</td>
        </tr>`
      )
      .join('');
  }

  async function loadCases() {
    const data = await api('/api/moderation/cases');
    if (!data.cases.length) {
      el('cases-table-body').innerHTML = '<tr><td colspan="6" class="muted">Sin sanciones registradas.</td></tr>';
      return;
    }
    el('cases-table-body').innerHTML = data.cases
      .map(
        (c) => `<tr>
          <td><strong>#${c.caseNumber}</strong></td>
          <td><span class="badge ${c.compromisedAccount ? 'badge-danger' : 'badge-accent'}">${escapeHtml(c.action)}</span></td>
          <td><code>${escapeHtml(c.targetUserId)}</code></td>
          <td>${escapeHtml(c.reason)}</td>
          <td>${c.active ? 'Activo' : 'Limpiado'}</td>
          <td>${escapeHtml(formatDateShort(c.createdAt))}</td>
        </tr>`
      )
      .join('');
  }

  async function loadTop10() {
    const data = await api('/api/levels/leaderboard');
    if (!data.leaderboard.length) {
      el('top10-table-body').innerHTML = '<tr><td colspan="4" class="muted">Todavía no hay XP registrada.</td></tr>';
      return;
    }
    const medals = ['🥇', '🥈', '🥉'];
    el('top10-table-body').innerHTML = data.leaderboard
      .map(
        (r) => `<tr>
          <td><strong>${medals[r.rank - 1] || `#${r.rank}`}</strong></td>
          <td>${escapeHtml(r.username)}</td>
          <td>${r.level}</td>
          <td>${Number(r.xp).toLocaleString('es-ES')} XP</td>
        </tr>`
      )
      .join('');
  }

  function renderWhitelist(domains) {
    if (!domains.length) {
      el('whitelist-tags').innerHTML = '<span class="muted">No hay dominios permitidos.</span>';
      return;
    }
    el('whitelist-tags').innerHTML = domains
      .map((d) => `<span class="tag"><span>${escapeHtml(d)}</span><button type="button" data-del-domain="${escapeHtml(d)}">×</button></span>`)
      .join('');
    el('whitelist-tags').querySelectorAll('button[data-del-domain]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const data = await api(`/api/automod/whitelist/${encodeURIComponent(btn.dataset.delDomain)}`, { method: 'DELETE' });
          renderWhitelist(data.domains);
          toast('Dominio eliminado de la whitelist.');
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  function renderBadwords() {
    if (!state.badwords.length) {
      el('badword-tags').innerHTML = '<span class="muted">No hay palabras prohibidas.</span>';
      return;
    }
    el('badword-tags').innerHTML = state.badwords
      .map((w) => `<span class="tag"><span>${escapeHtml(w)}</span><button type="button" data-del-word="${escapeHtml(w)}">×</button></span>`)
      .join('');
    el('badword-tags').querySelectorAll('button[data-del-word]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const target = btn.dataset.delWord;
        state.badwords = state.badwords.filter((w) => w !== target);
        try {
          await api('/api/modules/automod', { method: 'PATCH', body: JSON.stringify({ config: { bannedWords: state.badwords } }) });
          renderBadwords();
          toast('Palabra eliminada del filtro.');
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function loadWhitelist() { renderWhitelist((await api('/api/automod/whitelist')).domains); }

  function renderLevelRoles(rewards) {
    if (!rewards.length) {
      el('level-roles-list').innerHTML = '<span class="muted">No hay metas de nivel configuradas.</span>';
      return;
    }
    el('level-roles-list').innerHTML = rewards
      .map((r) => `<div class="list-row"><div><strong>Nivel ${r.level}</strong> → @${escapeHtml(roleName(r.roleId))}<div class="row-meta">ID Rol: ${escapeHtml(r.roleId)}</div></div><button class="btn btn-danger" type="button" data-del-level="${r.level}">Eliminar</button></div>`)
      .join('');
    el('level-roles-list').querySelectorAll('button[data-del-level]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const data = await api(`/api/levels/roles/${btn.dataset.delLevel}`, { method: 'DELETE' });
          renderLevelRoles(data.rewards);
          toast('Meta eliminada.');
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function loadLevelRoles() { renderLevelRoles((await api('/api/levels/roles')).rewards); }

  function renderResponses(filter = '') {
    const q = filter.trim().toLowerCase();
    const list = state.responses.filter((r) => {
      if (!q) return true;
      return `${r.category} ${(r.triggerKeywords || []).join(' ')} ${r.responseEs} ${r.responseEn}`.toLowerCase().includes(q);
    });
    if (!list.length) {
      el('responses-list').innerHTML = '<span class="muted">No se encontraron respuestas personalizadas.</span>';
      return;
    }
    el('responses-list').innerHTML = list
      .map(
        (r) => `<div class="list-row"><div><strong>[${escapeHtml(r.category)}]</strong> Prioridad ${r.priority} — <code>${escapeHtml((r.triggerKeywords || []).join(', '))}</code><div class="row-meta"><strong>ES:</strong> ${escapeHtml(r.responseEs)}</div><div class="row-meta"><strong>EN:</strong> ${escapeHtml(r.responseEn)}</div></div><button class="btn btn-danger" type="button" data-del-resp="${r.id}">Eliminar</button></div>`
      )
      .join('');
    el('responses-list').querySelectorAll('button[data-del-resp]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/nori/responses/${btn.dataset.delResp}`, { method: 'DELETE' });
          await loadResponses();
          toast('Respuesta eliminada.');
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function loadResponses() {
    state.responses = (await api('/api/nori/responses')).responses || [];
    renderResponses(el('resp-search').value || '');
  }

  async function loadContexts() {
    const { contexts } = await api('/api/nori/contexts');
    if (!contexts.length) {
      el('contexts-list').innerHTML = '<span class="muted">Aún no hay contextos personalizados por canal.</span>';
      return;
    }
    el('contexts-list').innerHTML = contexts
      .map(
        (c) => `<div class="list-row"><div><strong>#${escapeHtml(channelName(c.channelId))}</strong> — ${escapeHtml(c.label)}<div class="row-meta">${escapeHtml(c.description || 'Sin descripción')}</div><div class="row-meta"><strong>Reglas:</strong> ${escapeHtml(c.customRules || 'Ninguna')} • Auto-respuesta: ${c.allowAutoReply ? 'Sí' : 'No'}</div></div><button class="btn btn-danger" type="button" data-del-ctx="${escapeHtml(c.channelId)}">Eliminar</button></div>`
      )
      .join('');
    el('contexts-list').querySelectorAll('button[data-del-ctx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/nori/contexts/${encodeURIComponent(btn.dataset.delCtx)}`, { method: 'DELETE' });
          await loadContexts();
          toast('Contexto eliminado.');
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  function bindForms() {
    el('btn-close-preview').onclick = () => el('preview-modal').classList.add('hidden');
    el('preview-modal').onclick = (e) => { if (e.target === el('preview-modal')) el('preview-modal').classList.add('hidden'); };

    el('btn-refresh-status').onclick = () => loadStatus().then(() => toast('Estado actualizado.'));
    el('btn-refresh-tickets').onclick = () => loadTickets().then(() => toast('Tickets actualizados.'));
    el('btn-refresh-cases').onclick = () => loadCases().then(() => toast('Casos actualizados.'));
    el('btn-refresh-top').onclick = () => loadTop10().then(() => toast('Top 10 actualizado.'));

    const doLogout = async () => { await fetch('/auth/logout', { method: 'POST' }); window.location.href = '/'; };
    el('btn-logout').onclick = doLogout;
    el('btn-logout-unauth').onclick = doLogout;

    el('rules-title-input').addEventListener('input', updateRulesPreview);
    el('rules-markdown-input').addEventListener('input', updateRulesPreview);
    el('resp-search').addEventListener('input', (e) => renderResponses(e.target.value));

    el('btn-save-rules').onclick = async () => {
      try {
        await api('/api/settings', {
          method: 'PUT',
          body: JSON.stringify({
            rulesChannelId: el('rules-channel-select').value,
            rulesTitle: el('rules-title-input').value,
            rulesMarkdown: el('rules-markdown-input').value
          })
        });
        toast('Borrador de reglas guardado (no se envió nada a Discord).');
      } catch (err) { toast(err.message, 'error'); }
    };

    el('btn-publish-rules').onclick = async () => {
      try {
        await api('/api/rules/publish', {
          method: 'POST',
          body: JSON.stringify({
            channelId: el('rules-channel-select').value,
            title: el('rules-title-input').value,
            markdown: el('rules-markdown-input').value
          })
        });
        toast('¡Reglas oficiales publicadas en Discord! 📜💙');
      } catch (err) { toast(err.message, 'error'); }
    };

    el('btn-publish-ticket-panel').onclick = async () => {
      try {
        const channelId = el('ticket-panel-channel').value;
        await api('/api/tickets/panel', { method: 'POST', body: JSON.stringify({ channelId }) });
        toast('¡Panel de tickets publicado en Discord! 🎫💙');
      } catch (err) { toast(err.message, 'error'); }
    };

    el('settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      payload.levelUpMessagesEnabled = el('chk-levelup-enabled').checked;
      try {
        const data = await api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
        await api('/api/modules/joinToCreate', {
          method: 'PATCH',
          body: JSON.stringify({
            config: {
              defaultUserLimit: Number(el('jtc-default-limit').value || 5),
              channelNameTemplate: el('jtc-name-template').value || 'Sala de {user}'
            }
          })
        });
        state.settings = data.settings;
        populateDropdowns();
        toast('Configuración guardada correctamente.');
      } catch (err) { toast(err.message, 'error'); }
    });

    el('automod-config-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/api/modules/automod', {
          method: 'PATCH',
          body: JSON.stringify({
            config: {
              blockInvites: el('am-invites').checked,
              blockLinks: el('am-links').checked,
              maxMentions: Number(el('am-mentions').value || 5),
              spamMaxMessages: Number(el('am-spam-max').value || 5),
              compromisedAction: el('am-comp-action').value,
              bannedWords: state.badwords
            }
          })
        });
        await api('/api/modules/moderation', {
          method: 'PATCH',
          body: JSON.stringify({ config: { warnWindowDays: Number(el('mod-warn-window').value || 7) } })
        });
        toast('Reglas de Automod y escalado guardadas.');
      } catch (err) { toast(err.message, 'error'); }
    });

    el('badword-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = el('badword-input');
      const word = input.value.trim().toLowerCase();
      if (!word) return;
      state.badwords = Array.from(new Set([...state.badwords, word]));
      try {
        await api('/api/modules/automod', { method: 'PATCH', body: JSON.stringify({ config: { bannedWords: state.badwords } }) });
        input.value = '';
        renderBadwords();
        toast(`Palabra "${word}" añadida al filtro.`);
      } catch (err) { toast(err.message, 'error'); }
    });

    el('levels-config-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/api/modules/levels', {
          method: 'PATCH',
          body: JSON.stringify({
            config: {
              minXp: Number(el('lvl-min-xp').value || 15),
              maxXp: Number(el('lvl-max-xp').value || 25),
              cooldownSeconds: Number(el('lvl-cooldown').value || 60)
            }
          })
        });
        toast('Ajustes de XP guardados.');
      } catch (err) { toast(err.message, 'error'); }
    });

    el('whitelist-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = el('whitelist-input');
      try {
        const data = await api('/api/automod/whitelist', { method: 'POST', body: JSON.stringify({ domain: input.value }) });
        input.value = '';
        renderWhitelist(data.domains);
        toast('Dominio añadido a la whitelist.');
      } catch (err) { toast(err.message, 'error'); }
    });

    el('level-role-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const data = await api('/api/levels/roles', {
          method: 'PUT',
          body: JSON.stringify({ level: Number(el('level-input').value), roleId: el('level-role-select').value })
        });
        el('level-input').value = '';
        renderLevelRoles(data.rewards);
        toast('Meta de nivel guardada.');
      } catch (err) { toast(err.message, 'error'); }
    });

    el('nori-sim-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = el('sim-input').value.trim();
      const channelId = el('sim-channel').value || 'simulator';
      const box = el('sim-output');
      try {
        const res = await api('/api/nori/simulate', { method: 'POST', body: JSON.stringify({ text, channelId }) });
        box.classList.remove('hidden');
        box.innerHTML = `
          <div class="sim-meta">
            <span class="badge badge-accent">Idioma: ${escapeHtml(String(res.lang || '').toUpperCase())}</span>
            <span class="badge badge-open">Origen: ${escapeHtml(res.source)}${res.skillId ? ` (${escapeHtml(res.skillId)})` : ''}${res.matchedIntentId ? ` (${escapeHtml(res.matchedIntentId)})` : ''}</span>
            ${res.shouldLogToGeneralLogs ? '<span class="badge badge-danger">Alerta a logs</span>' : ''}
          </div>
          <div>${renderMarkdownPreview(res.reply)}</div>
        `;
      } catch (err) { toast(err.message, 'error'); }
    });

    el('response-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const triggerKeywords = el('resp-keywords').value.split(',').map((k) => k.trim()).filter(Boolean);
      try {
        await api('/api/nori/responses', {
          method: 'POST',
          body: JSON.stringify({
            category: el('resp-category').value,
            priority: Number(el('resp-priority').value || 30),
            triggerKeywords,
            responseEs: el('resp-es').value,
            responseEn: el('resp-en').value,
            enabled: true
          })
        });
        e.target.reset();
        el('resp-priority').value = '30';
        await loadResponses();
        toast('Respuesta personalizada añadida.');
      } catch (err) { toast(err.message, 'error'); }
    });

    el('context-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api(`/api/nori/contexts/${encodeURIComponent(el('ctx-channel-id').value)}`, {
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
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  async function boot() {
    initTabs();
    bindForms();
    try {
      const me = await api('/api/me');
      if (!me.authenticated) {
        el('login-view').classList.remove('hidden');
        if (new URLSearchParams(window.location.search).get('error')) {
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

      state.user = me.user;
      state.guildName = me.guildName || 'TFLives';
      el('user-name').textContent = me.user.globalName || me.user.username;
      el('user-avatar-letter').textContent = (me.user.globalName || me.user.username || 'A').slice(0, 1).toUpperCase();
      el('guild-name').textContent = state.guildName;
      el('app-view').classList.remove('hidden');

      await loadSettings();
      await loadStatus();
      await Promise.all([
        loadModules(),
        loadWhitelist(),
        loadLevelRoles(),
        loadResponses(),
        loadContexts(),
        loadTickets(),
        loadCases(),
        loadTop10(),
        mountCardEditor('welcome', 'welcome-editor-mount'),
        mountCardEditor('boost', 'boost-editor-mount')
      ]);
    } catch (err) {
      el('login-view').classList.remove('hidden');
      const errBox = el('login-error');
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  }

  boot();
})();
