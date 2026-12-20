import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type EmbedBuilder,
  type GuildMember,
  type TextChannel
} from 'discord.js';
import { DEFAULT_RULES_MARKDOWN, DEFAULT_RULES_TITLE } from '../../config/constants';
import type { BotContext } from '../../core/context';
import { isGuildAdmin } from '../../core/context';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';

const MAX_EMBED_DESC = 3900;

/**
 * Divide un Markdown largo en bloques seguros para embeds de Discord (<= 3900 caracteres)
 * respetando encabezados y saltos de línea para no cortar reglas a la mitad.
 */
export function splitMarkdownForEmbeds(markdown: string, maxChunk = MAX_EMBED_DESC): string[] {
  const cleaned = markdown.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChunk) return [cleaned];

  const sections = cleaned.split(/\n(?=##\s+)/);
  const chunks: string[] = [];
  let current = '';

  for (const section of sections) {
    if (section.length > maxChunk) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      const lines = section.split('\n');
      let lineBuf = '';
      for (const line of lines) {
        if ((lineBuf + '\n' + line).length > maxChunk) {
          if (lineBuf) chunks.push(lineBuf.trim());
          lineBuf = line.slice(0, maxChunk);
        } else {
          lineBuf = lineBuf ? `${lineBuf}\n${line}` : line;
        }
      }
      if (lineBuf) chunks.push(lineBuf.trim());
      continue;
    }

    const candidate = current ? `${current}\n\n${section}` : section;
    if (candidate.length > maxChunk) {
      if (current) chunks.push(current.trim());
      current = section;
    } else {
      current = candidate;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export function buildRulesEmbeds(title: string, markdown: string): EmbedBuilder[] {
  const chunks = splitMarkdownForEmbeds(markdown);
  const safeTitle = (title || DEFAULT_RULES_TITLE).trim().slice(0, 250);
  if (chunks.length === 0) return [];

  return chunks.map((chunk, index) => {
    const embed = createNoriEmbed(
      chunks.length > 1
        ? `Nori • Reglas Oficiales (${index + 1}/${chunks.length})`
        : 'Nori • Reglas Oficiales de TFLives'
    ).setDescription(chunk);
    if (index === 0) {
      embed.setTitle(safeTitle);
    }
    return embed;
  });
}

export async function publishRulesToChannel(
  ctx: BotContext,
  guildId: string,
  channelIdOverride?: string | null
): Promise<{ ok: boolean; channelId?: string; messageIds?: string[]; error?: string }> {
  const settings = await ctx.guildRepo.getSettings(guildId);
  const targetChannelId = channelIdOverride || settings.rulesChannelId;
  if (!targetChannelId) {
    return { ok: false, error: 'No hay canal de reglas configurado. Selecciónalo en el Dashboard o pásalo en el comando.' };
  }

  const markdown = settings.rulesMarkdown?.trim() || DEFAULT_RULES_MARKDOWN;
  const title = settings.rulesTitle?.trim() || DEFAULT_RULES_TITLE;
  const embeds = buildRulesEmbeds(title, markdown);
  if (embeds.length === 0) {
    return { ok: false, error: 'El contenido de reglas está vacío.' };
  }

  const channel = (await ctx.client.channels.fetch(targetChannelId).catch(() => null)) as TextChannel | null;
  if (!channel || !('send' in channel)) {
    return { ok: false, error: 'No encontré ese canal o Nori no tiene permisos para escribir ahí.' };
  }

  const messageIds: string[] = [];
  // Discord permite hasta 10 embeds por mensaje y 6000 chars totales; enviamos 1 por mensaje para máxima claridad
  for (const embed of embeds) {
    const sent = await channel.send({ embeds: [embed] });
    messageIds.push(sent.id);
  }

  return { ok: true, channelId: channel.id, messageIds };
}

const commands = [
  new SlashCommandBuilder()
    .setName('rules')
    .setDescription('Publica manualmente el embed de reglas oficiales (nunca se envía solo)')
    .addSubcommand((sub) =>
      sub
        .setName('publish')
        .setDescription('Publica las reglas guardadas en el Dashboard')
        .addChannelOption((o) =>
          o
            .setName('canal')
            .setDescription('Canal donde publicar (por defecto el configurado en el Dashboard)')
            .addChannelTypes(ChannelType.GuildText)
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON()
];

/**
 * Módulo de Reglas: SIEMPRE ACTIVO, pero NUNCA se envía automáticamente.
 * Solo se publica bajo acción manual explícita del administrador desde el Dashboard o `/rules publish`.
 */
export const rulesModule: BotModule = {
  key: 'rules',
  name: 'Reglas Oficiales (Manual)',
  description: 'Siempre activo. Permite pegar reglas en Markdown en el Dashboard y publicarlas como embed #509efc únicamente cuando tú pulses publicar.',
  defaultEnabled: true,
  alwaysActive: true,
  defaultConfig: {},
  commands,
  register() {
    // Intencionalmente vacío: este módulo NUNCA envía mensajes de forma automática.
  },
  async handleCommand(interaction, ctx) {
    if (interaction.commandName !== 'rules' || !interaction.guild) return false;
    const member = interaction.member as GuildMember | null;
    if (!member || !(await isGuildAdmin(member, ctx))) {
      await interaction.reply({
        content: 'Solo administradores pueden publicar las reglas del servidor.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const overrideChannel = interaction.options.getChannel('canal');
    const result = await publishRulesToChannel(ctx, interaction.guild.id, overrideChannel?.id);
    if (!result.ok) {
      await interaction.editReply(`No pude publicar las reglas: ${result.error}`);
      return true;
    }

    await interaction.editReply(
      `¡Listo! Reglas oficiales publicadas correctamente en <#${result.channelId}> (${result.messageIds?.length ?? 1} embed/s). 💙`
    );
    return true;
  }
};
