import { Events, type TextChannel } from 'discord.js';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';

function formatBoostTemplate(
  template: string,
  vars: { user: string; username: string; server: string; boostCount: number; boostTier: number }
): string {
  return template
    .replace(/\{user\}/g, vars.user)
    .replace(/\{username\}/g, vars.username)
    .replace(/\{server\}/g, vars.server)
    .replace(/\{boostCount\}/g, String(vars.boostCount))
    .replace(/\{boostTier\}/g, String(vars.boostTier));
}

export const boostModule: BotModule = {
  key: 'boost',
  name: 'Agradecimiento por Server Boost',
  description: 'Envía un mensaje o embed personalizable desde el Dashboard cada vez que alguien boostea el servidor.',
  defaultEnabled: true,
  defaultConfig: {},
  commands: [],
  register(ctx) {
    ctx.client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
      const startedBoosting = !oldMember.premiumSince && Boolean(newMember.premiumSince);
      if (!startedBoosting) return;

      const guildId = newMember.guild.id;
      if (!(await ctx.modules.isEnabled(guildId, 'boost'))) return;

      const settings = await ctx.guildRepo.getSettings(guildId);
      if (!settings.boostChannelId) return;

      const channel = (await ctx.client.channels
        .fetch(settings.boostChannelId)
        .catch(() => null)) as TextChannel | null;
      if (!channel || !('send' in channel)) return;

      const vars = {
        user: `<@${newMember.id}>`,
        username: newMember.user.username,
        server: newMember.guild.name,
        boostCount: newMember.guild.premiumSubscriptionCount ?? 1,
        boostTier: newMember.guild.premiumTier ?? 0
      };

      if (settings.boostUseEmbed) {
        const embed = createNoriEmbed('TFLives • Server Boost')
          .setTitle(formatBoostTemplate(settings.boostEmbedTitle || '¡Nuevo Server Boost!', vars))
          .setDescription(
            formatBoostTemplate(
              settings.boostEmbedDescription || '¡Gracias {user} por boostear **{server}**!',
              vars
            )
          )
          .setThumbnail(newMember.user.displayAvatarURL());
        await channel.send({ content: vars.user, embeds: [embed] }).catch(() => undefined);
      } else {
        const content = formatBoostTemplate(
          settings.boostMessageText || '¡Muchas gracias {user} por boostear **{server}**!',
          vars
        );
        await channel.send({ content }).catch(() => undefined);
      }
    });
  }
};
