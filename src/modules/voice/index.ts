import { eq } from 'drizzle-orm';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Events,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
  type GuildMember,
  type OverwriteResolvable,
  type VoiceChannel
} from 'discord.js';
import { DEFAULT_JTC_USER_LIMIT } from '../../config/constants';
import { isGuildAdmin } from '../../core/context';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';
import { tempVoiceChannels } from '../../db/schema';

export function buildVoiceControlComponents(opts: {
  locked?: boolean;
  hidden?: boolean;
} = {}): Array<ActionRowBuilder<ButtonBuilder>> {
  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('voice:btn:limit')
      .setLabel('Límite')
      .setEmoji('👥')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('voice:btn:rename')
      .setLabel('Renombrar')
      .setEmoji('✏️')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('voice:btn:togglelock')
      .setLabel(opts.locked ? 'Desbloquear' : 'Bloquear')
      .setEmoji(opts.locked ? '🔓' : '🔒')
      .setStyle(opts.locked ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('voice:btn:togglehide')
      .setLabel(opts.hidden ? 'Mostrar' : 'Ocultar')
      .setEmoji(opts.hidden ? '👁️' : '🙈')
      .setStyle(ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('voice:btn:permit')
      .setLabel('Permitir')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('voice:btn:kick')
      .setLabel('Expulsar')
      .setEmoji('👢')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('voice:btn:transfer')
      .setLabel('Transferir dueño')
      .setEmoji('👑')
      .setStyle(ButtonStyle.Secondary)
  );

  return [row1, row2];
}

export function buildVoiceControlEmbed(
  ownerId: string,
  userLimit: number,
  locked = false,
  hidden = false
) {
  return createNoriEmbed('Nori • Control de Sala Temporal')
    .setTitle('Panel de tu sala de voz temporal 🎙️')
    .setDescription(
      [
        `¡Hola <@${ownerId}>! Soy **Nori** 💙 Aquí tienes tu mini **dashboard** para controlar tu sala de voz sin complicaciones:`,
        '',
        '• **👥 Límite** — Cambia cuántas personas pueden entrar (`0` = sin límite).',
        '• **✏️ Renombrar** — Dale un nombre único a tu sala.',
        '• **🔒 Bloquear / Desbloquear** — Cierra o abre el acceso para todos.',
        '• **🙈 Ocultar / Mostrar** — Oculta o muestra tu canal en la lista.',
        '• **✅ Permitir** — Autoriza a un amigo aunque la sala esté bloqueada/oculta.',
        '• **👢 Expulsar** — Desconecta a alguien de tu sala.',
        '• **👑 Transferir dueño** — Pásale el control a otro miembro.',
        '',
        '*Cuando todos salgan, la sala se eliminará automáticamente.*'
      ].join('\n')
    )
    .addFields(
      { name: 'Dueño', value: `<@${ownerId}>`, inline: true },
      { name: 'Límite actual', value: userLimit === 0 ? 'Sin límite' : `${userLimit} personas`, inline: true },
      { name: 'Estado', value: `${locked ? '🔒 Bloqueada' : '🔓 Abierta'} • ${hidden ? '🙈 Oculta' : '👁️ Visible'}`, inline: true }
    );
}

function getChannelPrivacyState(channel: VoiceChannel) {
  const everyoneOw = channel.permissionOverwrites.cache.get(channel.guild.roles.everyone.id);
  const locked = Boolean(everyoneOw?.deny.has(PermissionFlagsBits.Connect));
  const hidden = Boolean(everyoneOw?.deny.has(PermissionFlagsBits.ViewChannel));
  return { locked, hidden };
}

async function refreshControlPanel(
  voiceChannel: VoiceChannel,
  ownerId: string,
  controlMessageId?: string | null
): Promise<void> {
  if (!controlMessageId) return;
  const { locked, hidden } = getChannelPrivacyState(voiceChannel);
  const msgManager = (voiceChannel as unknown as { messages?: { fetch: (id: string) => Promise<{ edit: (opts: unknown) => Promise<unknown> }> } }).messages;
  if (!msgManager) return;
  const msg = await msgManager.fetch(controlMessageId).catch(() => null);
  if (!msg) return;
  await msg
    .edit({
      embeds: [buildVoiceControlEmbed(ownerId, voiceChannel.userLimit, locked, hidden)],
      components: buildVoiceControlComponents({ locked, hidden })
    })
    .catch(() => undefined);
}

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
  description: 'Crea salas de voz temporales (máx. 5 por defecto) con dashboard interactivo de botones y formularios dentro del chat del canal de voz.',
  defaultEnabled: true,
  defaultConfig: {
    defaultUserLimit: DEFAULT_JTC_USER_LIMIT,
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

      if (settings.jtcChannelId && newState.channelId === settings.jtcChannelId && newState.member) {
        const template = cfg.channelNameTemplate || 'Sala de {user}';
        const name = template.replace('{user}', newState.member.displayName).slice(0, 90);
        const parentId = settings.jtcCategoryId ?? newState.channel?.parentId ?? undefined;
        const limit =
          typeof cfg.defaultUserLimit === 'number' && cfg.defaultUserLimit >= 0
            ? cfg.defaultUserLimit
            : DEFAULT_JTC_USER_LIMIT;

        const overwrites: OverwriteResolvable[] = [
          {
            id: newState.member.id,
            allow: [
              PermissionFlagsBits.Connect,
              PermissionFlagsBits.Speak,
              PermissionFlagsBits.MoveMembers,
              PermissionFlagsBits.ManageChannels,
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages
            ]
          }
        ];

        // Permisos explícitos para Nori para garantizar que pueda enviar y actualizar el dashboard en el canal de voz
        if (ctx.client.user) {
          overwrites.push({
            id: ctx.client.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.Connect,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.EmbedLinks,
              PermissionFlagsBits.ManageChannels,
              PermissionFlagsBits.MoveMembers
            ]
          });
        }

        const created = await guild.channels
          .create({
            name,
            type: ChannelType.GuildVoice,
            parent: parentId,
            userLimit: limit,
            permissionOverwrites: overwrites
          })
          .catch(() => null);

        if (created) {
          await newState.member.voice.setChannel(created).catch(() => undefined);

          let controlMessageId: string | null = null;
          const voiceText = created as unknown as {
            send?: (payload: unknown) => Promise<{ id: string }>;
          };
          if (typeof voiceText.send === 'function') {
            const sent = await voiceText
              .send({
                content: `<@${newState.member.id}>`,
                embeds: [buildVoiceControlEmbed(newState.member.id, limit, false, false)],
                components: buildVoiceControlComponents({ locked: false, hidden: false })
              })
              .catch(() => null);
            controlMessageId = sent?.id ?? null;
          }

          await ctx.db
            .insert(tempVoiceChannels)
            .values({
              channelId: created.id,
              guildId: guild.id,
              ownerId: newState.member.id,
              controlMessageId
            })
            .onConflictDoNothing();
        }
      }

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
      await interaction.reply({ content: 'Debes estar dentro de tu sala de voz temporal para usar esto.', flags: MessageFlags.Ephemeral });
      return true;
    }

    const [tracked] = await ctx.db
      .select()
      .from(tempVoiceChannels)
      .where(eq(tempVoiceChannels.channelId, voiceChannel.id))
      .limit(1);

    const isOwnerOrAdmin =
      tracked && (tracked.ownerId === interaction.user.id || (member && (await isGuildAdmin(member, ctx))));

    if (!isOwnerOrAdmin) {
      await interaction.reply({ content: 'Solo el dueño de esta sala temporal puede configurarla 💙', flags: MessageFlags.Ephemeral });
      return true;
    }

    const sub = interaction.options.getSubcommand();
    if (sub === 'lock') {
      await voiceChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, { Connect: false });
      await refreshControlPanel(voiceChannel, tracked.ownerId, tracked.controlMessageId);
      await interaction.reply({ content: '🔒 Listo, tu sala de voz ahora está bloqueada para todos.', flags: MessageFlags.Ephemeral });
    } else if (sub === 'unlock') {
      await voiceChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, { Connect: null });
      await refreshControlPanel(voiceChannel, tracked.ownerId, tracked.controlMessageId);
      await interaction.reply({ content: '🔓 ¡Abierta! Tu sala de voz ya permite entradas.', flags: MessageFlags.Ephemeral });
    } else if (sub === 'limit') {
      const limit = interaction.options.getInteger('cantidad', true);
      await voiceChannel.setUserLimit(limit);
      await refreshControlPanel(voiceChannel, tracked.ownerId, tracked.controlMessageId);
      await interaction.reply({
        content: limit === 0 ? '👥 Límite eliminado (sin límite).' : `👥 Límite actualizado a **${limit}** personas.`,
        flags: MessageFlags.Ephemeral
      });
    } else if (sub === 'rename') {
      const name = interaction.options.getString('nombre', true);
      await voiceChannel.setName(name);
      await refreshControlPanel(voiceChannel, tracked.ownerId, tracked.controlMessageId);
      await interaction.reply({ content: `✏️ ¡Genial! Sala renombrada a **${name}**.`, flags: MessageFlags.Ephemeral });
    } else if (sub === 'kick') {
      const target = interaction.options.getUser('usuario', true);
      const targetMember = voiceChannel.members.get(target.id);
      if (!targetMember) {
        await interaction.reply({ content: 'Ese usuario no está en tu sala ahora mismo.', flags: MessageFlags.Ephemeral });
        return true;
      }
      await targetMember.voice.disconnect('Expulsado por el dueño de la sala temporal');
      await interaction.reply({ content: `👢 <@${target.id}> fue desconectado de tu sala.`, flags: MessageFlags.Ephemeral });
    }

    return true;
  },

  async handleComponent(interaction, ctx) {
    if (!interaction.guild || !interaction.channelId) return false;
    const isVoiceControl =
      (interaction.isButton() && interaction.customId.startsWith('voice:btn:')) ||
      (interaction.isModalSubmit() && interaction.customId.startsWith('voice:modal:')) ||
      (interaction.isUserSelectMenu() && interaction.customId.startsWith('voice:user:'));

    if (!isVoiceControl) return false;

    const [tracked] = await ctx.db
      .select()
      .from(tempVoiceChannels)
      .where(eq(tempVoiceChannels.channelId, interaction.channelId))
      .limit(1);

    if (!tracked) {
      await interaction.reply({
        content: 'Esta sala temporal ya no está activa.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const member = interaction.member as GuildMember;
    const isAllowed = tracked.ownerId === interaction.user.id || (await isGuildAdmin(member, ctx));
    if (!isAllowed) {
      await interaction.reply({
        content: `Solo <@${tracked.ownerId}> (el dueño de esta sala) puede usar estos controles. 💙`,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const voiceChannel = (await interaction.guild.channels.fetch(tracked.channelId).catch(() => null)) as VoiceChannel | null;
    if (!voiceChannel || voiceChannel.type !== ChannelType.GuildVoice) {
      await interaction.reply({ content: 'No pude encontrar este canal de voz.', flags: MessageFlags.Ephemeral });
      return true;
    }

    if (interaction.isButton()) {
      const action = interaction.customId.replace('voice:btn:', '');

      if (action === 'limit') {
        const modal = new ModalBuilder()
          .setCustomId('voice:modal:limit')
          .setTitle('Cambiar límite de usuarios')
          .addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('limit')
                .setLabel('Número máximo de personas (0 = sin límite)')
                .setPlaceholder('Ej: 5')
                .setValue(String(voiceChannel.userLimit || DEFAULT_JTC_USER_LIMIT))
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
                .setMaxLength(2)
            )
          );
        await interaction.showModal(modal);
        return true;
      }

      if (action === 'rename') {
        const modal = new ModalBuilder()
          .setCustomId('voice:modal:rename')
          .setTitle('Renombrar tu sala de voz')
          .addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('name')
                .setLabel('Nuevo nombre del canal')
                .setValue(voiceChannel.name.slice(0, 80))
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
                .setMaxLength(80)
            )
          );
        await interaction.showModal(modal);
        return true;
      }

      if (action === 'togglelock') {
        const current = getChannelPrivacyState(voiceChannel);
        const nextLocked = !current.locked;
        await voiceChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
          Connect: nextLocked ? false : null
        });
        await interaction.update({
          embeds: [buildVoiceControlEmbed(tracked.ownerId, voiceChannel.userLimit, nextLocked, current.hidden)],
          components: buildVoiceControlComponents({ locked: nextLocked, hidden: current.hidden })
        });
        return true;
      }

      if (action === 'togglehide') {
        const current = getChannelPrivacyState(voiceChannel);
        const nextHidden = !current.hidden;
        await voiceChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
          ViewChannel: nextHidden ? false : null
        });
        await interaction.update({
          embeds: [buildVoiceControlEmbed(tracked.ownerId, voiceChannel.userLimit, current.locked, nextHidden)],
          components: buildVoiceControlComponents({ locked: current.locked, hidden: nextHidden })
        });
        return true;
      }

      if (action === 'permit') {
        const picker = new UserSelectMenuBuilder()
          .setCustomId('voice:user:permit')
          .setPlaceholder('Elige a quién permitir entrar a tu sala')
          .setMinValues(1)
          .setMaxValues(1);
        await interaction.reply({
          content: 'Selecciona al amigo que podrá ver y entrar en esta sala aunque esté bloqueada u oculta:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(picker)],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      if (action === 'kick') {
        const picker = new UserSelectMenuBuilder()
          .setCustomId('voice:user:kick')
          .setPlaceholder('Elige a quién desconectar de tu sala')
          .setMinValues(1)
          .setMaxValues(1);
        await interaction.reply({
          content: 'Selecciona al usuario que deseas expulsar de la sala:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(picker)],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      if (action === 'transfer') {
        const picker = new UserSelectMenuBuilder()
          .setCustomId('voice:user:transfer')
          .setPlaceholder('Elige al nuevo dueño de esta sala')
          .setMinValues(1)
          .setMaxValues(1);
        await interaction.reply({
          content: 'Selecciona a quién le pasarás el control de esta sala:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(picker)],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }
    }

    if (interaction.isModalSubmit()) {
      const action = interaction.customId.replace('voice:modal:', '');

      if (action === 'limit') {
        const raw = interaction.fields.getTextInputValue('limit').trim();
        const limit = Number.parseInt(raw, 10);
        if (!Number.isFinite(limit) || limit < 0 || limit > 99) {
          await interaction.reply({
            content: 'Introduce un número válido entre `0` y `99`.',
            flags: MessageFlags.Ephemeral
          });
          return true;
        }
        await voiceChannel.setUserLimit(limit);
        await refreshControlPanel(voiceChannel, tracked.ownerId, tracked.controlMessageId);
        await interaction.reply({
          content: limit === 0 ? '👥 Límite quitado (sin límite).' : `👥 Límite actualizado a **${limit}** personas.`,
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      if (action === 'rename') {
        const nextName = interaction.fields.getTextInputValue('name').trim().slice(0, 80);
        if (!nextName) {
          await interaction.reply({ content: 'El nombre no puede estar vacío.', flags: MessageFlags.Ephemeral });
          return true;
        }
        await voiceChannel.setName(nextName);
        await refreshControlPanel(voiceChannel, tracked.ownerId, tracked.controlMessageId);
        await interaction.reply({
          content: `✏️ ¡Listo! Sala renombrada a **${nextName}**.`,
          flags: MessageFlags.Ephemeral
        });
        return true;
      }
    }

    if (interaction.isUserSelectMenu()) {
      const targetId = interaction.values[0];
      const action = interaction.customId.replace('voice:user:', '');

      if (action === 'permit') {
        await voiceChannel.permissionOverwrites
          .edit(targetId, {
            ViewChannel: true,
            Connect: true,
            Speak: true,
            SendMessages: true
          })
          .catch(() => undefined);
        await interaction.reply({
          content: `✅ <@${targetId}> ahora tiene permiso para entrar y hablar en tu sala.`,
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      if (action === 'kick') {
        if (targetId === tracked.ownerId) {
          await interaction.reply({ content: 'No puedes expulsarte a ti mismo 😅', flags: MessageFlags.Ephemeral });
          return true;
        }
        const targetMember = voiceChannel.members.get(targetId);
        if (!targetMember) {
          await interaction.reply({ content: 'Ese usuario no está conectado en tu sala.', flags: MessageFlags.Ephemeral });
          return true;
        }
        await targetMember.voice.disconnect('Expulsado desde el panel de la sala temporal');
        await interaction.reply({ content: `👢 <@${targetId}> ha sido desconectado de tu sala.`, flags: MessageFlags.Ephemeral });
        return true;
      }

      if (action === 'transfer') {
        await ctx.db
          .update(tempVoiceChannels)
          .set({ ownerId: targetId })
          .where(eq(tempVoiceChannels.channelId, tracked.channelId));
        await voiceChannel.permissionOverwrites
          .edit(targetId, {
            Connect: true,
            Speak: true,
            MoveMembers: true,
            ManageChannels: true,
            ViewChannel: true,
            SendMessages: true
          })
          .catch(() => undefined);
        await refreshControlPanel(voiceChannel, targetId, tracked.controlMessageId);
        await interaction.reply({
          content: `👑 Ahora <@${targetId}> es el nuevo dueño de esta sala temporal.`,
          flags: MessageFlags.Ephemeral
        });
        return true;
      }
    }

    return true;
  }
};
