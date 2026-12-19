import { eq } from 'drizzle-orm';
import {
  ChannelType,
  Events,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type VoiceChannel
} from 'discord.js';
import type { BotModule } from '../../core/module';
import { tempVoiceChannels } from '../../db/schema';

const commands = [
  new SlashCommandBuilder()
    .setName('voice')
    .setDescription('Controla tu sala de voz temporal (Join-to-Create)')
    .addSubcommand((sub) => sub.setName('lock').setDescription('Bloquea tu sala para que nadie más entre'))
    .addSubcommand((sub) => sub.setName('unlock').setDescription('Abre tu sala de voz temporal'))
    .addSubcommand((sub) =>
      sub
        .setName('limit')
        .setDescription('Establece el límite de usuarios (0 = sin límite)')
        .addIntegerOption((o) =>
          o.setName('cantidad').setDescription('Límite (0-99)').setMinValue(0).setMaxValue(99).setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('rename')
        .setDescription('Cambia el nombre de tu sala de voz')
        .addStringOption((o) => o.setName('nombre').setDescription('Nuevo nombre').setMaxLength(80).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('kick')
        .setDescription('Desconecta a un usuario de tu sala temporal')
        .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
    )
    .toJSON()
];

export const joinToCreateModule: BotModule = {
  key: 'joinToCreate',
  name: 'Join-to-Create (Voz Temporal)',
  description: 'Crea salas de voz temporales automáticamente al entrar a un canal generador y las borra cuando quedan vacías.',
  defaultEnabled: true,
  defaultConfig: {
    defaultUserLimit: 0,
    channelNameTemplate: 'Sala de {user}'
  },
  commands,
  register(ctx) {
    ctx.client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
      const guild = newState.guild ?? oldState.guild;
      if (!guild) return;
      if (!(await ctx.modules.isEnabled(guild.id, 'joinToCreate'))) return;

      const settings = await ctx.guildRepo.getSettings(guild.id);
      const cfg = await ctx.modules.getConfig<{
        defaultUserLimit: number;
        channelNameTemplate: string;
      }>(guild.id, 'joinToCreate');

      // Crear sala cuando entra al canal generador
      if (settings.jtcChannelId && newState.channelId === settings.jtcChannelId && newState.member) {
        const template = cfg.channelNameTemplate || 'Sala de {user}';
        const name = template.replace('{user}', newState.member.displayName).slice(0, 90);
        const parentId = settings.jtcCategoryId ?? newState.channel?.parentId ?? undefined;

        const created = await guild.channels
          .create({
            name,
            type: ChannelType.GuildVoice,
            parent: parentId,
            userLimit: cfg.defaultUserLimit || 0,
            permissionOverwrites: [
              {
                id: newState.member.id,
                allow: [
                  PermissionFlagsBits.Connect,
                  PermissionFlagsBits.Speak,
                  PermissionFlagsBits.MoveMembers,
                  PermissionFlagsBits.ManageChannels
                ]
              }
            ]
          })
          .catch(() => null);

        if (created) {
          await ctx.db
            .insert(tempVoiceChannels)
            .values({
              channelId: created.id,
              guildId: guild.id,
              ownerId: newState.member.id
            })
            .onConflictDoNothing();
          await newState.member.voice.setChannel(created).catch(() => undefined);
        }
      }

      // Borrar sala temporal cuando queda vacía
      if (oldState.channelId && oldState.channelId !== newState.channelId) {
        const [tracked] = await ctx.db
          .select()
          .from(tempVoiceChannels)
          .where(eq(tempVoiceChannels.channelId, oldState.channelId))
          .limit(1);

        if (tracked) {
          const ch = guild.channels.cache.get(oldState.channelId) as VoiceChannel | undefined;
          if (!ch || ch.members.size === 0) {
            await ctx.db
              .delete(tempVoiceChannels)
              .where(eq(tempVoiceChannels.channelId, oldState.channelId));
            await ch?.delete('Sala temporal vacía').catch(() => undefined);
          }
        }
      }
    });
  },
  async handleCommand(interaction, ctx) {
    if (interaction.commandName !== 'voice' || !interaction.guild) return false;
    const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    const voiceChannel = member?.voice.channel as VoiceChannel | null;
    if (!voiceChannel) {
      await interaction.reply({ content: 'Debes estar dentro de tu sala de voz temporal.', flags: MessageFlags.Ephemeral });
      return true;
    }

    const [tracked] = await ctx.db
      .select()
      .from(tempVoiceChannels)
      .where(eq(tempVoiceChannels.channelId, voiceChannel.id))
      .limit(1);

    if (!tracked || tracked.ownerId !== interaction.user.id) {
      await interaction.reply({ content: 'Solo el dueño de esta sala temporal puede configurarla.', flags: MessageFlags.Ephemeral });
      return true;
    }

    const sub = interaction.options.getSubcommand();
    if (sub === 'lock') {
      await voiceChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, { Connect: false });
      await interaction.reply({ content: '🔒 Tu sala de voz ahora está bloqueada.', flags: MessageFlags.Ephemeral });
    } else if (sub === 'unlock') {
      await voiceChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, { Connect: null });
      await interaction.reply({ content: '🔓 Tu sala de voz ahora está abierta.', flags: MessageFlags.Ephemeral });
    } else if (sub === 'limit') {
      const limit = interaction.options.getInteger('cantidad', true);
      await voiceChannel.setUserLimit(limit);
      await interaction.reply({
        content: limit === 0 ? 'Límite eliminado.' : `Límite actualizado a **${limit}** usuarios.`,
        flags: MessageFlags.Ephemeral
      });
    } else if (sub === 'rename') {
      const name = interaction.options.getString('nombre', true);
      await voiceChannel.setName(name);
      await interaction.reply({ content: `Sala renombrada a **${name}**.`, flags: MessageFlags.Ephemeral });
    } else if (sub === 'kick') {
      const target = interaction.options.getUser('usuario', true);
      const targetMember = voiceChannel.members.get(target.id);
      if (!targetMember) {
        await interaction.reply({ content: 'Ese usuario no está en tu sala.', flags: MessageFlags.Ephemeral });
        return true;
      }
      await targetMember.voice.disconnect('Expulsado por el dueño de la sala temporal');
      await interaction.reply({ content: `<@${target.id}> fue desconectado de tu sala.`, flags: MessageFlags.Ephemeral });
    }

    return true;
  }
};
