import { EmbedBuilder } from 'discord.js';
import { BOT_NAME, NORI_COLOR } from '../config/constants';

export function createNoriEmbed(footerText?: string): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(NORI_COLOR)
    .setFooter({ text: footerText ?? `${BOT_NAME} • TFLives` })
    .setTimestamp();
}
