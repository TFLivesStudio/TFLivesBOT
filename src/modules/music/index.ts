import { MessageFlags, SlashCommandBuilder, type GuildMember } from 'discord.js';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';
import { GuildMusicQueue } from './queue';

const queueManager = new GuildMusicQueue();

// Carga diferida de @discordjs/voice para ahorrar RAM mientras el módulo esté desactivado
function loadVoiceLibrary(): typeof import('@discordjs/voice') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@discordjs/voice') as typeof import('@discordjs/voice');
  } catch {
    return null;
  }
}

const commands = [
  new SlashCommandBuilder()
    .setName('play')
    .setDescription('Añade una pista a la cola de música (módulo desactivado por defecto)')
    .addStringOption((o) => o.setName('url').setDescription('URL de audio o stream').setRequired(true))
    .toJSON(),
  new SlashCommandBuilder().setName('skip').setDescription('Salta la pista actual').toJSON(),
  new SlashCommandBuilder().setName('stop').setDescription('Detiene la reproducción y limpia la cola').toJSON(),
  new SlashCommandBuilder().setName('pause').setDescription('Pausa la pista actual').toJSON(),
  new SlashCommandBuilder().setName('resume').setDescription('Reanuda la reproducción').toJSON(),
  new SlashCommandBuilder().setName('queue').setDescription('Muestra la cola de música').toJSON(),
  new SlashCommandBuilder().setName('nowplaying').setDescription('Muestra la pista actual').toJSON()
];

export const musicModule: BotModule = {
  key: 'music',
  name: 'Música',
  description: 'Cola de reproducción y conexión a voz con carga diferida. Desactivado por defecto para respetar los 256 MB de RAM del host gratuito.',
  defaultEnabled: false,
  defaultConfig: {
    maxQueueSize: 25
  },
  commands,
  register() {
    // Carga bajo demanda al ejecutar un comando con el módulo habilitado
  },
  async handleCommand(interaction, ctx) {
    const cmd = interaction.commandName;
    if (!['play', 'skip', 'stop', 'pause', 'resume', 'queue', 'nowplaying'].includes(cmd) || !interaction.guild) {
      return false;
    }

    const guildId = interaction.guild.id;
    if (!(await ctx.modules.isEnabled(guildId, 'music'))) {
      await interaction.reply({
        content: 'El módulo de música está **desactivado por defecto** para cuidar los 256 MB de RAM. Un administrador puede activarlo desde el Dashboard.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (cmd === 'queue') {
      const state = queueManager.getState(guildId);
      const lines: string[] = [];
      if (state.current) {
        lines.push(`**Actual${state.paused ? ' (pausada)' : ''}:** ${state.current.title} (${state.current.url})`);
      }
      state.tracks.slice(0, 10).forEach((t, i) => {
        lines.push(`**${i + 1}.** ${t.title} — pedido por <@${t.requestedBy}>`);
      });
      const embed = createNoriEmbed('Música • Cola')
        .setTitle('Cola de reproducción')
        .setDescription(lines.length > 0 ? lines.join('\n') : 'La cola está vacía.');
      await interaction.reply({ embeds: [embed] });
      return true;
    }

    if (cmd === 'nowplaying') {
      const state = queueManager.getState(guildId);
      await interaction.reply({
        embeds: [
          createNoriEmbed('Música • Reproduciendo').setDescription(
            state.current
              ? `**${state.current.title}**${state.paused ? ' *(pausada)*' : ''}\n${state.current.url}`
              : 'No hay ninguna pista en reproducción.'
          )
        ]
      });
      return true;
    }

    if (cmd === 'skip') {
      const next = queueManager.skip(guildId);
      await interaction.reply(
        next ? `⏭️ Saltado. Siguiente: **${next.title}**.` : '⏭️ Cola terminada.'
      );
      return true;
    }

    if (cmd === 'pause') {
      const ok = queueManager.pause(guildId);
      await interaction.reply(ok ? '⏸️ Reproducción pausada.' : 'No hay nada reproduciéndose o ya estaba en pausa.');
      return true;
    }

    if (cmd === 'resume') {
      const ok = queueManager.resume(guildId);
      await interaction.reply(ok ? '▶️ Reproducción reanudada.' : 'No había ninguna pista en pausa.');
      return true;
    }

    if (cmd === 'stop') {
      queueManager.stop(guildId);
      const voice = loadVoiceLibrary();
      voice?.getVoiceConnection(guildId)?.destroy();
      await interaction.reply('⏹️ Reproducción detenida y cola limpia.');
      return true;
    }

    // /play
    const rawUrl = interaction.options.getString('url', true).trim();
    const member = interaction.member as GuildMember | null;
    const voiceChannel = member?.voice.channel;
    if (!voiceChannel) {
      await interaction.reply({
        content: 'Únete primero a un canal de voz para reproducir música.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') throw new Error('Invalid protocol');
    } catch {
      await interaction.reply({
        content: 'Proporciona una URL HTTP/HTTPS válida.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const voice = loadVoiceLibrary();
    if (!voice) {
      await interaction.reply({
        content: 'No se pudo cargar `@discordjs/voice` en este entorno.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    voice.joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId,
      adapterCreator: interaction.guild.voiceAdapterCreator as unknown as Parameters<
        typeof voice.joinVoiceChannel
      >[0]['adapterCreator']
    });

    const result = queueManager.enqueue(guildId, {
      url: parsedUrl.toString(),
      title: parsedUrl.hostname + parsedUrl.pathname.slice(0, 40),
      requestedBy: interaction.user.id,
      addedAt: Date.now()
    });

    const embed = createNoriEmbed('Música • Cola')
      .setTitle(result.isFirst ? 'Añadido y listo para reproducir' : `Añadido en posición #${result.position}`)
      .setDescription(`${parsedUrl.toString()}\n*(Nota: para streaming de YouTube/MP3 en VPS añade ffmpeg + extractor de tu preferencia).*`);
    await interaction.reply({ embeds: [embed] });
    return true;
  }
};
