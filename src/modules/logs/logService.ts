import type { AttachmentBuilder, Client, EmbedBuilder, TextBasedChannel } from 'discord.js';
import type { GuildRepository } from '../../db/repositories/guildRepo';
import { logger } from '../../core/logger';
import { withRetry } from '../../core/retry';

export class LogService {
  constructor(
    private readonly client: Client,
    private readonly guildRepo: GuildRepository
  ) {}

  private async sendToChannel(
    guildId: string,
    channelId: string | null,
    label: string,
    embed: EmbedBuilder,
    files?: AttachmentBuilder[]
  ): Promise<boolean> {
    if (!channelId) return false;
    try {
      const channel = await this.client.channels.fetch(channelId).catch(() => null);
      if (!channel || !channel.isTextBased() || !('send' in channel)) {
        logger.warn('logs', `Canal de ${label} (${channelId}) no encontrado o sin acceso en guild ${guildId}.`);
        return false;
      }
      await withRetry(
        () =>
          (channel as TextBasedChannel & { send: (opts: unknown) => Promise<unknown> }).send({
            embeds: [embed],
            ...(files && files.length > 0 ? { files } : {})
          }),
        { scope: `logs:${label}` }
      );
      return true;
    } catch (err) {
      logger.warn('logs', `No se pudo enviar log a ${label} (${channelId})`, err);
      return false;
    }
  }

  /**
   * Canal general de logs (`logs`): moderación, automod, mensajes, miembros, roles, canales y voz.
   */
  async logGeneral(guildId: string, embed: EmbedBuilder): Promise<boolean> {
    const settings = await this.guildRepo.getSettings(guildId);
    return this.sendToChannel(guildId, settings.generalLogChannelId, 'logs', embed);
  }

  /**
   * Canal exclusivo de tickets (`tickets logs`): aperturas, reclamos, usuarios añadidos/quitados, cierres, reaperturas y HTML.
   */
  async logTicket(
    guildId: string,
    embed: EmbedBuilder,
    files?: AttachmentBuilder[]
  ): Promise<boolean> {
    const settings = await this.guildRepo.getSettings(guildId);
    return this.sendToChannel(guildId, settings.ticketLogChannelId, 'tickets logs', embed, files);
  }
}
