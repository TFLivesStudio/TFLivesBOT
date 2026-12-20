import { Events, SlashCommandBuilder } from 'discord.js';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';
import { createIAProvider, type IAProvider } from './aiProvider';
import { generateNoriReply } from './engine';

let aiProviderInstance: IAProvider | null = null;
const replyCooldowns = new Map<string, number>();

const commands = [
  new SlashCommandBuilder()
    .setName('nori')
    .setDescription('Pregúntale algo a Nori (detecta automáticamente ES/EN)')
    .addStringOption((o) =>
      o.setName('pregunta').setDescription('Tu pregunta o mensaje para Nori').setRequired(true)
    )
    .toJSON()
];

export const assistantModule: BotModule = {
  key: 'assistant',
  name: 'Motor de Asistencia de Nori',
  description: 'Respuestas modulares bilingües (ES/EN) con personalidad de Nori, filtro estricto de seguridad, contexto por canal e interfaz opcional de IA.',
  defaultEnabled: true,
  defaultConfig: {
    cooldownSeconds: 4,
    replyOnKeywords: false
  },
  commands,
  register(ctx) {
    aiProviderInstance = createIAProvider(ctx.env);

    ctx.client.on(Events.MessageCreate, async (message) => {
      if (!message.guild || message.author.bot || !ctx.client.user) return;
      const guildId = message.guild.id;
      if (!(await ctx.modules.isEnabled(guildId, 'assistant'))) return;

      const isMentioned = message.mentions.has(ctx.client.user.id);
      const cfg = await ctx.modules.getConfig<{ cooldownSeconds: number; replyOnKeywords: boolean }>(
        guildId,
        'assistant'
      );

      if (!isMentioned && !cfg.replyOnKeywords) return;

      const context = await ctx.guildRepo.getChannelContext(guildId, message.channelId);
      if (!isMentioned && context && !context.allowAutoReply) return;

      const cooldownKey = `${guildId}:${message.author.id}`;
      const now = Date.now();
      const cooldownMs = Math.max(1, cfg.cooldownSeconds ?? 4) * 1000;
      const last = replyCooldowns.get(cooldownKey) ?? 0;
      if (now - last < cooldownMs) return;
      replyCooldowns.set(cooldownKey, now);

      const cleanedText = message.content
        .replace(new RegExp(`<@!?${ctx.client.user.id}>`, 'g'), '')
        .trim();
      if (!cleanedText && isMentioned) {
        await message.reply('¡Dime! Soy **Nori** 💙 ¿En qué te ayudo hoy?').catch(() => undefined);
        return;
      }

      const responses = await ctx.guildRepo.listNoriResponses(guildId, true);
      const settings = await ctx.guildRepo.getSettings(guildId);
      const result = await generateNoriReply({
        text: cleanedText,
        channelId: message.channelId,
        defaultLang: (settings.defaultLanguage === 'en' ? 'en' : 'es'),
        responses,
        channelContext: context,
        guildStats: {
          guildName: message.guild.name,
          memberCount: message.guild.memberCount,
          boostCount: message.guild.premiumSubscriptionCount ?? 0,
          boostTier: message.guild.premiumTier ?? 0
        },
        aiProvider: aiProviderInstance ?? undefined
      });

      if (result.shouldLogToGeneralLogs) {
        const alertEmbed = createNoriEmbed('Seguridad • Alerta crítica')
          .setTitle('Contenido grave/ilegal bloqueado por Nori')
          .addFields(
            { name: 'Usuario', value: `${message.author.tag} (<@${message.author.id}>)`, inline: true },
            { name: 'Canal', value: `<#${message.channelId}>`, inline: true },
            { name: 'Acción', value: 'Rechazo inmediato sin humor ni sarcasmo.' }
          );
        await ctx.logs.logGeneral(guildId, alertEmbed);
      }

      if (!isMentioned && result.source === 'fallback') return;

      await message.reply({ content: result.reply, allowedMentions: { repliedUser: false } }).catch(() => undefined);
    });
  },
  async handleCommand(interaction, ctx) {
    if (interaction.commandName !== 'nori' || !interaction.guild) return false;
    const guildId = interaction.guild.id;
    if (!(await ctx.modules.isEnabled(guildId, 'assistant'))) {
      await interaction.reply('Mi módulo de asistencia está desactivado en este momento.');
      return true;
    }

    const question = interaction.options.getString('pregunta', true);
    const [responses, context, settings] = await Promise.all([
      ctx.guildRepo.listNoriResponses(guildId, true),
      ctx.guildRepo.getChannelContext(guildId, interaction.channelId),
      ctx.guildRepo.getSettings(guildId)
    ]);

    const result = await generateNoriReply({
      text: question,
      channelId: interaction.channelId,
      defaultLang: settings.defaultLanguage === 'en' ? 'en' : 'es',
      responses,
      channelContext: context,
      guildStats: {
        guildName: interaction.guild.name,
        memberCount: interaction.guild.memberCount,
        boostCount: interaction.guild.premiumSubscriptionCount ?? 0,
        boostTier: interaction.guild.premiumTier ?? 0
      },
      aiProvider: aiProviderInstance ?? undefined
    });

    if (result.shouldLogToGeneralLogs) {
      const alertEmbed = createNoriEmbed('Seguridad • Alerta crítica')
        .setTitle('Contenido grave/ilegal bloqueado en /nori')
        .addFields(
          { name: 'Usuario', value: `${interaction.user.tag} (<@${interaction.user.id}>)`, inline: true },
          { name: 'Canal', value: `<#${interaction.channelId}>`, inline: true }
        );
      await ctx.logs.logGeneral(guildId, alertEmbed);
    }

    const embed = createNoriEmbed(`Nori • ${result.lang.toUpperCase()}`)
      .setDescription(result.reply);
    await interaction.reply({ embeds: [embed] });
    return true;
  }
};
