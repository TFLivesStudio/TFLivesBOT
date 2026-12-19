import { describe, expect, it } from 'vitest';
import { generateTicketTranscriptHtml } from '../src/modules/tickets/transcript';

describe('Generador de transcripciones HTML de tickets', () => {
  it('genera un HTML autocontenido fiel a Discord con #509efc, embeds, adjuntos y escape XSS', () => {
    const html = generateTicketTranscriptHtml({
      guildName: 'TFLives Studio',
      channelName: 'ticket-0007-bugs',
      ticketNumber: 7,
      categoryLabel: 'Bugs y Errores',
      creatorTag: 'Jugador#0001',
      creatorId: '111222333444555666',
      claimedByTag: 'Staff#0002',
      closedByTag: 'Staff#0002',
      closeReason: 'Resuelto correctamente',
      createdAt: new Date('2026-12-19T20:00:00Z'),
      closedAt: new Date('2026-12-19T20:45:00Z'),
      messages: [
        {
          id: 'm1',
          authorTag: 'Jugador#0001',
          authorId: '111222333444555666',
          avatarUrl: 'https://cdn.discordapp.com/avatars/1/abc.png',
          roleColor: '#509efc',
          content: 'Hola! <script>alert("xss")</script> tengo un bug con **modrinth**',
          timestamp: new Date('2026-12-19T20:01:00Z'),
          attachments: [
            {
              name: 'crash.png',
              url: 'https://cdn.discordapp.com/attachments/1/crash.png',
              contentType: 'image/png',
              size: 4096
            },
            {
              name: 'bad.txt',
              url: 'javascript:alert(1)',
              size: 120
            }
          ]
        },
        {
          id: 'm2',
          authorTag: 'Nori',
          authorId: '999888777666555444',
          isBot: true,
          isStaff: true,
          content: 'Gracias por reportarlo.',
          timestamp: new Date('2026-12-19T20:02:00Z'),
          embeds: [
            {
              title: 'Resumen inicial',
              description: 'Caso asignado al equipo.',
              color: '#509efc',
              fields: [{ name: 'Estado', value: 'Abierto', inline: true }]
            }
          ]
        }
      ]
    });

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('#509efc');
    expect(html).toContain('Ticket #0007');
    expect(html).toContain('Bugs y Errores');
    expect(html).toContain('Jugador#0001');
    expect(html).toContain('Staff#0002');
    expect(html).toContain('Resuelto correctamente');
    expect(html).toContain('color:#509efc');
    expect(html).toContain('class="badge badge-bot"');
    expect(html).toContain('class="badge badge-staff"');
    expect(html).toContain('Resumen inicial');
    expect(html).toContain('crash.png');
    // Protección XSS verificada
    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(html).not.toContain('href="javascript:alert(1)"');
  });
});
