import { NORI_COLOR_HEX } from '../../config/constants';

export interface TranscriptEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface TranscriptEmbed {
  title?: string;
  description?: string;
  color?: string;
  fields?: TranscriptEmbedField[];
  footer?: string;
}

export interface TranscriptAttachment {
  name: string;
  url: string;
  contentType?: string;
  size?: number;
}

export interface TranscriptMessage {
  id: string;
  authorTag: string;
  authorId: string;
  avatarUrl?: string;
  roleColor?: string;
  isBot?: boolean;
  isStaff?: boolean;
  content: string;
  timestamp: Date | string;
  edited?: boolean;
  embeds?: TranscriptEmbed[];
  attachments?: TranscriptAttachment[];
}

export interface TicketTranscriptData {
  guildName: string;
  channelName: string;
  ticketNumber: number;
  categoryLabel: string;
  creatorTag: string;
  creatorId: string;
  claimedByTag?: string | null;
  closedByTag: string;
  closeReason: string;
  createdAt: Date | string;
  closedAt: Date | string;
  messages: TranscriptMessage[];
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

function formatDate(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function formatBytes(size?: number): string {
  if (!size || size <= 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

function renderSafeMarkdown(raw: string): string {
  let out = escapeHtml(raw);
  // Código en línea
  out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // Negrita y cursiva
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Enlaces HTTP/HTTPS seguros
  out = out.replace(/(https?:\/\/[^\s&lt;&gt;]+)/g, (match) => {
    const clean = sanitizeUrl(match.replace(/&amp;/g, '&'));
    if (clean === '#') return match;
    return `<a href="${escapeHtml(clean)}" target="_blank" rel="noopener noreferrer">${match}</a>`;
  });
  return out.replace(/\n/g, '<br>');
}

function isImageAttachment(att: TranscriptAttachment): boolean {
  if (att.contentType && att.contentType.startsWith('image/')) return true;
  return /\.(png|jpe?g|gif|webp)$/i.test(att.name);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function generateTicketTranscriptHtml(data: TicketTranscriptData): string {
  const messagesHtml = data.messages
    .map((msg) => {
      const safeAvatar = msg.avatarUrl ? sanitizeUrl(msg.avatarUrl) : '#';
      const avatarEl =
        safeAvatar !== '#'
          ? `<img class="avatar" src="${escapeHtml(safeAvatar)}" alt="${escapeHtml(msg.authorTag)}">`
          : `<div class="avatar avatar-fallback">${escapeHtml(getInitials(msg.authorTag))}</div>`;

      const colorStyle =
        msg.roleColor && /^#[0-9a-f]{6}$/i.test(msg.roleColor)
          ? ` style="color:${msg.roleColor}"`
          : '';

      const badges = [
        msg.isBot ? '<span class="badge badge-bot">BOT</span>' : '',
        msg.isStaff ? '<span class="badge badge-staff">STAFF</span>' : ''
      ]
        .filter(Boolean)
        .join('');

      const editedTag = msg.edited ? ' <span class="edited">(editado)</span>' : '';
      const contentHtml = msg.content
        ? `<div class="content">${renderSafeMarkdown(msg.content)}${editedTag}</div>`
        : '';

      const embedsHtml = (msg.embeds ?? [])
        .map((emb) => {
          const borderColor =
            emb.color && /^#[0-9a-f]{6}$/i.test(emb.color) ? emb.color : NORI_COLOR_HEX;
          const fieldsHtml = (emb.fields ?? [])
            .map(
              (f) =>
                `<div class="embed-field${f.inline ? ' inline' : ''}"><div class="embed-field-name">${escapeHtml(
                  f.name
                )}</div><div class="embed-field-value">${renderSafeMarkdown(f.value)}</div></div>`
            )
            .join('');
          return `<div class="embed" style="border-left-color:${borderColor}">
            ${emb.title ? `<div class="embed-title">${escapeHtml(emb.title)}</div>` : ''}
            ${emb.description ? `<div class="embed-desc">${renderSafeMarkdown(emb.description)}</div>` : ''}
            ${fieldsHtml ? `<div class="embed-fields">${fieldsHtml}</div>` : ''}
            ${emb.footer ? `<div class="embed-footer">${escapeHtml(emb.footer)}</div>` : ''}
          </div>`;
        })
        .join('');

      const attachmentsHtml = (msg.attachments ?? [])
        .map((att) => {
          const safeUrl = sanitizeUrl(att.url);
          const sizeLabel = formatBytes(att.size);
          if (isImageAttachment(att) && safeUrl !== '#') {
            return `<div class="attachment-image-wrap">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">
                <img class="attachment-image" src="${escapeHtml(safeUrl)}" alt="${escapeHtml(att.name)}">
              </a>
              <div class="attachment-caption">${escapeHtml(att.name)}${sizeLabel ? ` (${sizeLabel})` : ''}</div>
            </div>`;
          }
          return `<div class="attachment-file">
            <span class="file-icon">📎</span>
            <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(att.name)}</a>
            ${sizeLabel ? `<span class="file-size">${sizeLabel}</span>` : ''}
          </div>`;
        })
        .join('');

      return `<article class="message" id="msg-${escapeHtml(msg.id)}">
        <div class="avatar-col">${avatarEl}</div>
        <div class="body-col">
          <div class="meta">
            <span class="author"${colorStyle}>${escapeHtml(msg.authorTag)}</span>
            ${badges}
            <span class="timestamp">${escapeHtml(formatDate(msg.timestamp))}</span>
          </div>
          ${contentHtml}
          ${embedsHtml}
          ${attachmentsHtml}
        </div>
      </article>`;
    })
    .join('\n');

  const ticketCode = String(data.ticketNumber).padStart(4, '0');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Transcripción Ticket #${escapeHtml(ticketCode)} — ${escapeHtml(data.guildName)}</title>
  <style>
    :root {
      --bg-primary: #313338;
      --bg-secondary: #2b2d31;
      --bg-tertiary: #1e1f22;
      --text-normal: #dbdee1;
      --text-muted: #949ba4;
      --header-primary: #f2f3f5;
      --accent: ${NORI_COLOR_HEX};
      --divider: #3f4147;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "gg sans", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif;
      background: var(--bg-primary);
      color: var(--text-normal);
      line-height: 1.45;
    }
    header {
      background: var(--bg-tertiary);
      border-bottom: 3px solid var(--accent);
      padding: 20px 24px;
    }
    .header-title {
      margin: 0;
      font-size: 20px;
      color: var(--header-primary);
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .header-pill {
      background: var(--accent);
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 10px;
      margin-top: 14px;
      background: var(--bg-secondary);
      padding: 14px;
      border-radius: 8px;
      border: 1px solid var(--divider);
    }
    .summary-item { font-size: 13px; }
    .summary-label { color: var(--text-muted); font-size: 11px; text-transform: uppercase; letter-spacing: .04em; }
    .summary-value { color: var(--header-primary); font-weight: 600; margin-top: 2px; word-break: break-word; }
    main { max-width: 1040px; margin: 0 auto; padding: 16px 20px 40px; }
    .message {
      display: flex;
      gap: 14px;
      padding: 8px 12px;
      border-radius: 6px;
    }
    .message:hover { background: rgba(0, 0, 0, 0.08); }
    .avatar-col { flex: 0 0 40px; }
    .avatar {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      object-fit: cover;
      display: block;
    }
    .avatar-fallback {
      background: var(--accent);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 14px;
    }
    .body-col { flex: 1; min-width: 0; }
    .meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .author { font-weight: 600; color: var(--header-primary); font-size: 15px; }
    .badge {
      font-size: 10px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 4px;
      text-transform: uppercase;
      color: #fff;
    }
    .badge-bot { background: #5865f2; }
    .badge-staff { background: var(--accent); }
    .timestamp { font-size: 12px; color: var(--text-muted); }
    .content { margin-top: 2px; font-size: 15px; word-wrap: break-word; }
    .content code {
      background: var(--bg-tertiary);
      padding: 1px 5px;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 13px;
    }
    a { color: #6ab5ff; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .edited { font-size: 11px; color: var(--text-muted); }
    .embed {
      margin-top: 6px;
      background: var(--bg-secondary);
      border-left: 4px solid var(--accent);
      border-radius: 4px;
      padding: 10px 14px;
      max-width: 560px;
    }
    .embed-title { color: var(--header-primary); font-weight: 700; font-size: 14px; margin-bottom: 4px; }
    .embed-desc { font-size: 14px; color: var(--text-normal); }
    .embed-fields { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
    .embed-field { flex: 1 1 100%; min-width: 140px; }
    .embed-field.inline { flex: 1 1 calc(33% - 10px); }
    .embed-field-name { font-size: 12px; font-weight: 700; color: var(--header-primary); margin-bottom: 2px; }
    .embed-field-value { font-size: 13px; color: var(--text-normal); }
    .embed-footer { margin-top: 8px; font-size: 11px; color: var(--text-muted); }
    .attachment-image-wrap { margin-top: 6px; }
    .attachment-image { max-width: 420px; max-height: 320px; border-radius: 6px; display: block; border: 1px solid var(--divider); }
    .attachment-caption { font-size: 12px; color: var(--text-muted); margin-top: 3px; }
    .attachment-file {
      margin-top: 6px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: var(--bg-secondary);
      border: 1px solid var(--divider);
      border-radius: 6px;
      padding: 8px 12px;
      font-size: 14px;
    }
    .file-size { color: var(--text-muted); font-size: 12px; }
    footer {
      text-align: center;
      color: var(--text-muted);
      font-size: 12px;
      padding: 18px;
      border-top: 1px solid var(--divider);
      background: var(--bg-tertiary);
    }
    .empty { color: var(--text-muted); text-align: center; padding: 36px 0; }
  </style>
</head>
<body>
  <header>
    <h1 class="header-title">
      <span>#${escapeHtml(data.channelName)}</span>
      <span class="header-pill">Ticket #${escapeHtml(ticketCode)}</span>
    </h1>
    <div class="summary-grid">
      <div class="summary-item">
        <div class="summary-label">Servidor</div>
        <div class="summary-value">${escapeHtml(data.guildName)}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">Categoría</div>
        <div class="summary-value">${escapeHtml(data.categoryLabel)}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">Abierto por</div>
        <div class="summary-value">${escapeHtml(data.creatorTag)} (${escapeHtml(data.creatorId)})</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">Atendido por</div>
        <div class="summary-value">${escapeHtml(data.claimedByTag || 'Sin reclamar')}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">Cerrado por</div>
        <div class="summary-value">${escapeHtml(data.closedByTag)}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">Motivo de cierre</div>
        <div class="summary-value">${escapeHtml(data.closeReason)}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">Fecha apertura</div>
        <div class="summary-value">${escapeHtml(formatDate(data.createdAt))}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">Fecha cierre</div>
        <div class="summary-value">${escapeHtml(formatDate(data.closedAt))}</div>
      </div>
    </div>
  </header>
  <main>
    ${messagesHtml || '<div class="empty">No se registraron mensajes en este ticket.</div>'}
  </main>
  <footer>
    Transcripción generada automáticamente por <strong>Nori (TFLivesBOT)</strong> • ${escapeHtml(String(data.messages.length))} mensajes registrados
  </footer>
</body>
</html>`;
}
