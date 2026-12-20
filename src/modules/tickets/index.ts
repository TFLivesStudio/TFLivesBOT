import { and, count, eq, sql } from 'drizzle-orm';
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
  type GuildMember,
  type OverwriteResolvable,
  type TextChannel
} from 'discord.js';
import {
  MAX_OPEN_TICKETS_PER_USER,
  TICKET_CATEGORIES,
  type TicketCategoryKey
} from '../../config/constants';
import type { BotContext } from '../../core/context';
import { isGuildAdmin, isTicketStaff } from '../../core/context';
import { createNoriEmbed } from '../../core/embed';
import { detectLanguage } from '../../core/language';
import type { BotModule } from '../../core/module';
import { tickets } from '../../db/schema';
import { generateNoriReply } from '../assistant/engine';
import {
  buildTicketModal,
  getTicketCategoryMeta,
  TICKET_MODAL_FIELDS
} from './categories';
import {
  generateTicketTranscriptHtml,
  type TranscriptMessage
} from './transcript';

function buildOpenTicketButtons(isClaimed = false): ActionRowBuilder<ButtonBuilder> {
  // Botones requeridos: Reclamar, Añadir usuario, Quitar usuario, Cerrar. (NO incluye renombrar)
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket:btn:claim')
      .setLabel(isClaimed ? 'Reclamado' : 'Reclamar')
      .setEmoji('🙋')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(isClaimed),
    new ButtonBuilder()
      .setCustomId('ticket:btn:adduser')
      .setLabel('Añadir usuario')
      .setEmoji('➕')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('ticket:btn:removeuser')
      .setLabel('Quitar usuario')
      .setEmoji('➖')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('ticket:btn:close')
      .setLabel('Cerrar')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );
}

function buildClosedTicketButtons(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket:btn:reopen')
      .setLabel('Reabrir')
      .setEmoji('🔓')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('ticket:btn:delete')
      .setLabel('Eliminar canal')
      .setEmoji('🗑️')
      .setStyle(ButtonStyle.Danger)
  );
}

async function countUserOpenTickets(
  ctx: BotContext,
  guildId: string,
  userId: string
): Promise<number> {
  const [row] = await ctx.db
    .select({ total: count() })
    .from(tickets)
    .where(
      and(
        eq(tickets.guildId, guildId),
        eq(tickets.creatorId, userId),
        eq(tickets.status, 'open')
      )
    );
  return Number(row?.total ?? 0);
}

async function fetchTranscriptMessages(
  channel: TextChannel,
  ticketRoleId: string | null,
  adminRoleId: string | null,
  maxMessages = 500
): Promise<TranscriptMessage[]> {
  const collected: TranscriptMessage[] = [];
  let lastId: string | undefined;

  while (collected.length < maxMessages) {
    const batch = await channel.messages.fetch({
      limit: Math.min(100, maxMessages - collected.length),
      ...(lastId ? { before: lastId } : {})
    });
    if (batch.size === 0) break;

    for (const msg of batch.values()) {
      const member = msg.member;
      const isStaff = Boolean(
        member &&
          ((ticketRoleId && member.roles.cache.has(ticketRoleId)) ||
            (adminRoleId && member.roles.cache.has(adminRoleId)) ||
            member.permissions.has(PermissionFlagsBits.Administrator))
      );

      collected.push({
        id: msg.id,
        authorTag: msg.author.tag,
        authorId: msg.author.id,
        avatarUrl: msg.author.displayAvatarURL({ extension: 'png', size: 64 }),
        roleColor: member?.displayHexColor && member.displayHexColor !== '#000000'
          ? member.displayHexColor
          : undefined,
        isBot: msg.author.bot,
        isStaff,
        content: msg.cleanContent || msg.content || '',
        timestamp: msg.createdAt,
        edited: Boolean(msg.editedTimestamp),
        embeds: msg.embeds.map((e) => ({
          title: e.title ?? undefined,
          description: e.description ?? undefined,
          color: e.hexColor ?? undefined,
          fields: e.fields.map((f) => ({ name: f.name, value: f.value, inline: f.inline })),
          footer: e.footer?.text ?? undefined
        })),
        attachments: [...msg.attachments.values()].map((a) => ({
          name: a.name,
          url: a.url,
          contentType: a.contentType ?? undefined,
          size: a.size
        }))
      });
    }

    lastId = batch.last()?.id;
    if (batch.size < 100) break;
  }

  return collected.reverse();
}

export async function publishTicketPanelToChannel(
  ctx: BotContext,
  guildId: string,
  channelId: string
): Promise<{ ok: boolean; channelId?: string; error?: string }> {
  const targetChannel = (await ctx.client.channels.fetch(channelId).catch(() => null)) as TextChannel | null;
  if (!targetChannel || !('send' in targetChannel)) {
    return { ok: false, error: 'Canal inválido o sin permisos para enviar el panel de tickets.' };
  }

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('ticket:select:category')
    .setPlaceholder('Selecciona una categoría para abrir un ticket...')
    .addOptions(
      TICKET_CATEGORIES.map((cat) => ({
        label: cat.labelEs,
        description: cat.descriptionEs,
        value: cat.key,
        emoji: cat.emoji
      }))
    );

  const embed = createNoriEmbed('Nori • Centro de Soporte')
    .setTitle('Soporte de TFLives — Abrir Ticket')
    .setDescription(
      [
        '¡Hola! Soy **Nori** 💙 Selecciona una categoría en el menú inferior para crear tu ticket.',
        '',
        TICKET_CATEGORIES.map((c) => `${c.emoji} **${c.labelEs}** — ${c.descriptionEs}`).join('\n'),
        '',
        `Puedes tener hasta **${MAX_OPEN_TICKETS_PER_USER} tickets abiertos** simultáneamente. Por favor no abras dos por el mismo problema.`
      ].join('\n')
    );

  await targetChannel.send({
    embeds: [embed],
    components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu)]
  });
  void guildId;
  return { ok: true, channelId: targetChannel.id };
}

const commands = [
  new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('Envía el panel único de tickets con las 5 categorías')
    .addChannelOption((o) =>
      o
        .setName('canal')
        .setDescription('Canal donde publicar el panel (por defecto este canal)')
        .addChannelTypes(ChannelType.GuildText)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Atajos rápidos para gestionar el ticket actual')
    .addSubcommand((sub) => sub.setName('claim').setDescription('Reclama el ticket actual (staff)'))
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Añade un usuario externo solo con permisos de este canal')
        .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Quita a un usuario externo de este canal')
        .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
    )
    .addSubcommand((sub) => sub.setName('close').setDescription('Abre el formulario para cerrar este ticket'))
    .toJSON()
];

export const ticketsModule: BotModule = {
  key: 'tickets',
  name: 'Sistema de Tickets',
  description: 'Panel único con 5 categorías, modals, máximo 3 por usuario, primera atención automática de Nori, transcripción HTML y tickets logs separados.',
  defaultEnabled: true,
  defaultConfig: {
    maxOpenPerUser: MAX_OPEN_TICKETS_PER_USER,
    maxTranscriptMessages: 500
  },
  commands,
  register() {
    // Interacciones despachadas en handleComponent
  },
  async handleCommand(interaction, ctx) {
    if (!interaction.guild) return false;
    const guildId = interaction.guild.id;

    if (interaction.commandName === 'ticket-panel') {
      const member = interaction.member as GuildMember | null;
      if (!member || !(await isGuildAdmin(member, ctx))) {
        await interaction.reply({
          content: 'Solo administradores pueden publicar el panel de tickets.',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      if (!(await ctx.modules.isEnabled(guildId, 'tickets'))) {
        await interaction.reply({
          content: 'El módulo de tickets está desactivado actualmente.',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      const targetChannel = (interaction.options.getChannel('canal') ?? interaction.channel) as TextChannel | null;
      if (!targetChannel) {
        await interaction.reply({ content: 'Canal inválido.', flags: MessageFlags.Ephemeral });
        return true;
      }
      const res = await publishTicketPanelToChannel(ctx, guildId, targetChannel.id);
      await interaction.reply({
        content: res.ok
          ? `Panel de tickets publicado en <#${res.channelId}>.`
          : `Error: ${res.error}`,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (interaction.commandName === 'ticket') {
      const sub = interaction.options.getSubcommand();
      const member = interaction.member as GuildMember;
      const isStaff = await isTicketStaff(member, ctx);
      const [ticketRow] = await ctx.db
        .select()
        .from(tickets)
        .where(eq(tickets.channelId, interaction.channelId))
        .limit(1);

      if (!ticketRow) {
        await interaction.reply({
          content: 'Este comando solo funciona dentro de un canal de ticket activo.',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      const padded = String(ticketRow.ticketNumber).padStart(4, '0');
      const channel = interaction.channel as TextChannel;

      if (sub === 'claim') {
        if (!isStaff) {
          await interaction.reply({ content: 'Solo el staff autorizado puede reclamar tickets.', flags: MessageFlags.Ephemeral });
          return true;
        }
        await ctx.db.update(tickets).set({ claimedBy: interaction.user.id }).where(eq(tickets.id, ticketRow.id));
        const logEmbed = createNoriEmbed('Tickets Logs • Reclamo')
          .setTitle(`Ticket #${padded} reclamado`)
          .addFields(
            { name: 'Canal', value: `<#${ticketRow.channelId}>`, inline: true },
            { name: 'Atendido por', value: `${interaction.user.tag} (<@${interaction.user.id}>)`, inline: true }
          );
        await ctx.logs.logTicket(guildId, logEmbed);
        await interaction.reply(`🙋 Este ticket ha sido reclamado por <@${interaction.user.id}>.`);
        return true;
      }

      if (sub === 'add') {
        if (!isStaff) {
          await interaction.reply({ content: 'Solo el staff puede añadir usuarios.', flags: MessageFlags.Ephemeral });
          return true;
        }
        const target = interaction.options.getUser('usuario', true);
        await channel.permissionOverwrites.edit(target.id, {
          ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true
        });
        const nextAdded = Array.from(new Set([...(ticketRow.addedUserIds ?? []), target.id]));
        await ctx.db.update(tickets).set({ addedUserIds: nextAdded }).where(eq(tickets.id, ticketRow.id));
        const logEmbed = createNoriEmbed('Tickets Logs • Usuario añadido')
          .setTitle(`Ticket #${padded} — Usuario añadido`)
          .addFields(
            { name: 'Canal', value: `<#${channel.id}>`, inline: true },
            { name: 'Usuario añadido', value: `<@${target.id}>`, inline: true },
            { name: 'Por', value: `<@${interaction.user.id}>`, inline: true }
          );
        await ctx.logs.logTicket(guildId, logEmbed);
        await interaction.reply(`➕ <@${interaction.user.id}> añadió a <@${target.id}> a este ticket (solo permisos de canal).`);
        return true;
      }

      if (sub === 'remove') {
        if (!isStaff) {
          await interaction.reply({ content: 'Solo el staff puede quitar usuarios.', flags: MessageFlags.Ephemeral });
          return true;
        }
        const target = interaction.options.getUser('usuario', true);
        if (target.id === ticketRow.creatorId) {
          await interaction.reply({ content: 'No puedes quitar al creador del ticket.', flags: MessageFlags.Ephemeral });
          return true;
        }
        await channel.permissionOverwrites.delete(target.id).catch(() => undefined);
        const nextAdded = (ticketRow.addedUserIds ?? []).filter((id) => id !== target.id);
        await ctx.db.update(tickets).set({ addedUserIds: nextAdded }).where(eq(tickets.id, ticketRow.id));
        const logEmbed = createNoriEmbed('Tickets Logs • Usuario quitado')
          .setTitle(`Ticket #${padded} — Usuario quitado`)
          .addFields(
            { name: 'Canal', value: `<#${channel.id}>`, inline: true },
            { name: 'Usuario quitado', value: `<@${target.id}>`, inline: true },
            { name: 'Por', value: `<@${interaction.user.id}>`, inline: true }
          );
        await ctx.logs.logTicket(guildId, logEmbed);
        await interaction.reply(`➖ <@${interaction.user.id}> quitó a <@${target.id}> de este ticket.`);
        return true;
      }

      if (sub === 'close') {
        if (!isStaff && interaction.user.id !== ticketRow.creatorId) {
          await interaction.reply({ content: 'Solo el creador o el staff pueden cerrar este ticket.', flags: MessageFlags.Ephemeral });
          return true;
        }
        const modal = new ModalBuilder()
          .setCustomId('ticket:close:confirm')
          .setTitle(`Confirmar cierre — Ticket #${padded}`)
          .addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('reason')
                .setLabel('Motivo de cierre')
                .setPlaceholder('Ej: Consulta resuelta, inactividad, etc.')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
                .setMaxLength(500)
            )
          );
        await interaction.showModal(modal);
        return true;
      }
    }

    return false;
  },

  async handleComponent(interaction, ctx) {
    if (!interaction.guild) return false;
    const guildId = interaction.guild.id;

    // 1. Selección de categoría en el panel
    if (interaction.isStringSelectMenu() && interaction.customId === 'ticket:select:category') {
      if (!(await ctx.modules.isEnabled(guildId, 'tickets'))) {
        await interaction.reply({
          content: 'El sistema de tickets está desactivado temporalmente.',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      const categoryKey = interaction.values[0] as TicketCategoryKey;
      const openCount = await countUserOpenTickets(ctx, guildId, interaction.user.id);
      if (openCount >= MAX_OPEN_TICKETS_PER_USER) {
        await interaction.reply({
          content: `Ya tienes **${openCount}/${MAX_OPEN_TICKETS_PER_USER} tickets abiertos**. Cierra alguno antes de abrir uno nuevo.`,
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      const modal = buildTicketModal(categoryKey);
      await interaction.showModal(modal);
      return true;
    }

    // 2. Envío del modal de apertura de ticket
    if (interaction.isModalSubmit() && interaction.customId.startsWith('ticket:modal:')) {
      const categoryKey = interaction.customId.replace('ticket:modal:', '') as TicketCategoryKey;
      const categoryMeta = getTicketCategoryMeta(categoryKey);
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const openCount = await countUserOpenTickets(ctx, guildId, interaction.user.id);
      if (openCount >= MAX_OPEN_TICKETS_PER_USER) {
        await interaction.editReply(
          `Ya tienes **${openCount}/${MAX_OPEN_TICKETS_PER_USER} tickets abiertos**. Cierra alguno antes de abrir otro.`
        );
        return true;
      }

      const settings = await ctx.guildRepo.getSettings(guildId);
      const [maxRow] = await ctx.db
        .select({ maxNum: sql<number>`COALESCE(MAX(${tickets.ticketNumber}), 0)` })
        .from(tickets)
        .where(eq(tickets.guildId, guildId));
      const ticketNumber = Number(maxRow?.maxNum ?? 0) + 1;
      const padded = String(ticketNumber).padStart(4, '0');

      const formData: Record<string, string> = {};
      for (const field of TICKET_MODAL_FIELDS[categoryKey]) {
        const value = interaction.fields.getTextInputValue(field.id)?.trim() ?? '';
        if (value) formData[field.label] = value;
      }

      const overwrites: OverwriteResolvable[] = [
        {
          id: interaction.guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel]
        },
        {
          id: interaction.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks
          ]
        }
      ];

      if (ctx.client.user) {
        overwrites.push({
          id: ctx.client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks
          ]
        });
      }

      if (settings.ticketRoleId) {
        overwrites.push({
          id: settings.ticketRoleId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks
          ]
        });
      }

      if (settings.adminRoleId && settings.adminRoleId !== settings.ticketRoleId) {
        overwrites.push({
          id: settings.adminRoleId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks
          ]
        });
      }

      const channelName = `ticket-${padded}-${categoryKey}`.slice(0, 95);
      const channel = await interaction.guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: settings.ticketCategoryId ?? undefined,
        topic: `Ticket #${padded} | ${categoryMeta.labelEs} | Creador: ${interaction.user.tag}`,
        permissionOverwrites: overwrites
      });

      await ctx.db.insert(tickets).values({
        guildId,
        channelId: channel.id,
        ticketNumber,
        creatorId: interaction.user.id,
        category: categoryKey,
        status: 'open',
        addedUserIds: [],
        formData
      });

      const formEmbed = createNoriEmbed(`Ticket #${padded} • ${categoryMeta.labelEs}`)
        .setTitle(`${categoryMeta.emoji} ${categoryMeta.labelEs} — #${padded}`)
        .setDescription(`Ticket abierto por <@${interaction.user.id}>.`)
        .addFields(
          Object.entries(formData).map(([name, value]) => ({
            name,
            value: value.slice(0, 1000)
          }))
        );

      await channel.send({
        content: `<@${interaction.user.id}>`,
        embeds: [formEmbed],
        components: [buildOpenTicketButtons(false)]
      });

      // Primera atención automática de Nori
      const combinedText = Object.values(formData).join(' ');
      const lang = detectLanguage(combinedText, settings.defaultLanguage === 'en' ? 'en' : 'es');
      const responses = await ctx.guildRepo.listNoriResponses(guildId, true);
      const noriResult = await generateNoriReply({
        text: combinedText,
        channelId: channel.id,
        defaultLang: lang,
        categoryHint: categoryKey,
        responses
      });

      const roleMention = settings.ticketRoleId ? `<@&${settings.ticketRoleId}>` : 'el equipo de soporte';

      if (categoryMeta.alwaysPingStaff || !noriResult.matched || noriResult.source === 'fallback') {
        const msgEs = `¡Hola <@${interaction.user.id}>! Soy **Nori** 💙 He recibido tu ticket de **${categoryMeta.labelEs}**. Avisaré enseguida a ${roleMention} para que te atiendan lo antes posible.`;
        const msgEn = `Hi <@${interaction.user.id}>! I'm **Nori** 💙 I've received your **${categoryMeta.labelEn}** ticket. I'm pinging ${roleMention} so someone can assist you shortly.`;
        await channel.send({
          content: lang === 'en' ? msgEn : msgEs,
          allowedMentions: settings.ticketRoleId ? { roles: [settings.ticketRoleId] } : undefined
        });
      } else {
        const triageEmbed = createNoriEmbed('Nori • Primera atención automática')
          .setDescription(
            (lang === 'en'
              ? `Hi <@${interaction.user.id}>! Here is what I found that may help right away:\n\n`
              : `¡Hola <@${interaction.user.id}>! Esto podría ayudarte de inmediato:\n\n`) +
              noriResult.reply
          );
        const pingRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId('ticket:btn:pingstaff')
            .setLabel(lang === 'en' ? 'I still need staff help' : 'Necesito ayuda del staff')
            .setEmoji('🔔')
            .setStyle(ButtonStyle.Primary)
        );
        await channel.send({ embeds: [triageEmbed], components: [pingRow] });
      }

      // Log exclusivo en `tickets logs`
      const logEmbed = createNoriEmbed('Tickets Logs • Apertura')
        .setTitle(`Ticket #${padded} abierto`)
        .addFields(
          { name: 'Canal', value: `<#${channel.id}>`, inline: true },
          { name: 'Categoría', value: categoryMeta.labelEs, inline: true },
          { name: 'Usuario', value: `${interaction.user.tag} (<@${interaction.user.id}>)`, inline: true }
        );
      await ctx.logs.logTicket(guildId, logEmbed);

      await interaction.editReply(`¡Listo! Tu ticket fue creado en <#${channel.id}>.`);
      return true;
    }

    // 3. Botones dentro del ticket
    if (interaction.isButton() && interaction.customId.startsWith('ticket:btn:')) {
      const action = interaction.customId.replace('ticket:btn:', '');
      const [ticketRow] = await ctx.db
        .select()
        .from(tickets)
        .where(eq(tickets.channelId, interaction.channelId))
        .limit(1);

      if (!ticketRow) {
        await interaction.reply({
          content: 'Este canal no corresponde a un ticket registrado.',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      const member = interaction.member as GuildMember;
      const settings = await ctx.guildRepo.getSettings(guildId);
      const isStaff = await isTicketStaff(member, ctx);
      const padded = String(ticketRow.ticketNumber).padStart(4, '0');

      if (action === 'pingstaff') {
        const mention = settings.ticketRoleId ? `<@&${settings.ticketRoleId}>` : 'el equipo de soporte';
        await interaction.reply({
          content: `🔔 Avisando a ${mention}, <@${interaction.user.id}> necesita atención personalizada en este ticket.`,
          allowedMentions: settings.ticketRoleId ? { roles: [settings.ticketRoleId] } : undefined
        });
        return true;
      }

      if (action === 'claim') {
        if (!isStaff) {
          await interaction.reply({
            content: 'Solo el staff autorizado de tickets puede reclamar este ticket.',
            flags: MessageFlags.Ephemeral
          });
          return true;
        }
        await ctx.db
          .update(tickets)
          .set({ claimedBy: interaction.user.id })
          .where(eq(tickets.id, ticketRow.id));

        const existingEmbed = interaction.message.embeds[0];
        const updatedEmbeds = existingEmbed
          ? [
              EmbedBuilder.from(existingEmbed).addFields({
                name: 'Atendido por',
                value: `<@${interaction.user.id}>`,
                inline: true
              })
            ]
          : undefined;
        await interaction.update({
          ...(updatedEmbeds ? { embeds: updatedEmbeds } : {}),
          components: [buildOpenTicketButtons(true)]
        });
        if ('send' in (interaction.channel ?? {})) {
          await (interaction.channel as TextChannel).send(
            `🙋 Este ticket ha sido reclamado por <@${interaction.user.id}>.`
          );
        }

        const logEmbed = createNoriEmbed('Tickets Logs • Reclamo')
          .setTitle(`Ticket #${padded} reclamado`)
          .addFields(
            { name: 'Canal', value: `<#${ticketRow.channelId}>`, inline: true },
            { name: 'Atendido por', value: `${interaction.user.tag} (<@${interaction.user.id}>)`, inline: true }
          );
        await ctx.logs.logTicket(guildId, logEmbed);
        return true;
      }

      if (action === 'adduser') {
        if (!isStaff) {
          await interaction.reply({
            content: 'Solo el staff puede añadir usuarios al ticket.',
            flags: MessageFlags.Ephemeral
          });
          return true;
        }
        const picker = new UserSelectMenuBuilder()
          .setCustomId('ticket:user:add')
          .setPlaceholder('Selecciona el usuario a añadir (solo permisos de canal)')
          .setMinValues(1)
          .setMaxValues(1);
        await interaction.reply({
          content: 'Selecciona a quién añadir. **Solo se le darán permisos en este canal (no se le asignará el rol de tickets).**',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(picker)],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      if (action === 'removeuser') {
        if (!isStaff) {
          await interaction.reply({
            content: 'Solo el staff puede quitar usuarios del ticket.',
            flags: MessageFlags.Ephemeral
          });
          return true;
        }
        const picker = new UserSelectMenuBuilder()
          .setCustomId('ticket:user:remove')
          .setPlaceholder('Selecciona el usuario a quitar de este ticket')
          .setMinValues(1)
          .setMaxValues(1);
        await interaction.reply({
          content: 'Selecciona el usuario al que deseas quitar acceso a este canal:',
          components: [new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(picker)],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      if (action === 'close') {
        if (!isStaff && interaction.user.id !== ticketRow.creatorId) {
          await interaction.reply({
            content: 'Solo el creador del ticket o el staff pueden cerrarlo.',
            flags: MessageFlags.Ephemeral
          });
          return true;
        }
        const modal = new ModalBuilder()
          .setCustomId('ticket:close:confirm')
          .setTitle(`Confirmar cierre — Ticket #${padded}`)
          .addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder()
                .setCustomId('reason')
                .setLabel('Motivo de cierre')
                .setPlaceholder('Ej: Consulta resuelta, inactividad, etc.')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
                .setMaxLength(500)
            )
          );
        await interaction.showModal(modal);
        return true;
      }

      if (action === 'reopen') {
        if (!isStaff) {
          await interaction.reply({
            content: 'Solo el staff puede reabrir tickets.',
            flags: MessageFlags.Ephemeral
          });
          return true;
        }
        const channel = interaction.channel as TextChannel;
        await channel.permissionOverwrites.edit(ticketRow.creatorId, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
          AttachFiles: true
        });
        await ctx.db
          .update(tickets)
          .set({ status: 'open', closedAt: null, closedBy: null, closeReason: null })
          .where(eq(tickets.id, ticketRow.id));

        await interaction.update({ components: [] });
        await channel.send({
          content: `🔓 Ticket reabierto por <@${interaction.user.id}>.`,
          components: [buildOpenTicketButtons(Boolean(ticketRow.claimedBy))]
        });

        const logEmbed = createNoriEmbed('Tickets Logs • Reapertura')
          .setTitle(`Ticket #${padded} reabierto`)
          .addFields(
            { name: 'Canal', value: `<#${ticketRow.channelId}>`, inline: true },
            { name: 'Reabierto por', value: `${interaction.user.tag} (<@${interaction.user.id}>)`, inline: true }
          );
        await ctx.logs.logTicket(guildId, logEmbed);
        return true;
      }

      if (action === 'delete') {
        if (!isStaff) {
          await interaction.reply({
            content: 'Solo el staff puede eliminar el canal del ticket.',
            flags: MessageFlags.Ephemeral
          });
          return true;
        }
        await interaction.reply('🗑️ Eliminando este canal de ticket en 3 segundos...');
        setTimeout(() => {
          (interaction.channel as TextChannel | null)?.delete('Ticket eliminado por staff').catch(() => undefined);
        }, 3000);
        return true;
      }

      return true;
    }

    // 4. Añadir o quitar usuario externo (solo permisos de canal, NUNCA el rol de tickets)
    if (interaction.isUserSelectMenu() && (interaction.customId === 'ticket:user:add' || interaction.customId === 'ticket:user:remove')) {
      const targetId = interaction.values[0];
      const [ticketRow] = await ctx.db
        .select()
        .from(tickets)
        .where(eq(tickets.channelId, interaction.channelId))
        .limit(1);

      if (!ticketRow) {
        await interaction.reply({ content: 'Ticket no encontrado.', flags: MessageFlags.Ephemeral });
        return true;
      }
      const channel = interaction.channel as TextChannel;
      const padded = String(ticketRow.ticketNumber).padStart(4, '0');

      if (interaction.customId === 'ticket:user:add') {
        await channel.permissionOverwrites.edit(targetId, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
          AttachFiles: true
        });
        const nextAdded = Array.from(new Set([...(ticketRow.addedUserIds ?? []), targetId]));
        await ctx.db
          .update(tickets)
          .set({ addedUserIds: nextAdded })
          .where(eq(tickets.id, ticketRow.id));

        await interaction.reply({
          content: `✅ <@${targetId}> añadido a este canal (sin modificar sus roles).`,
          flags: MessageFlags.Ephemeral
        });
        await channel.send(`➕ <@${interaction.user.id}> añadió a <@${targetId}> a este ticket.`);

        const logEmbed = createNoriEmbed('Tickets Logs • Usuario añadido')
          .setTitle(`Ticket #${padded} — Usuario añadido`)
          .addFields(
            { name: 'Canal', value: `<#${channel.id}>`, inline: true },
            { name: 'Usuario añadido', value: `<@${targetId}>`, inline: true },
            { name: 'Por', value: `<@${interaction.user.id}>`, inline: true }
          );
        await ctx.logs.logTicket(guildId, logEmbed);
      } else {
        if (targetId === ticketRow.creatorId) {
          await interaction.reply({
            content: 'No puedes quitar al creador del ticket de su propio canal.',
            flags: MessageFlags.Ephemeral
          });
          return true;
        }
        await channel.permissionOverwrites.delete(targetId).catch(() => undefined);
        const nextAdded = (ticketRow.addedUserIds ?? []).filter((id) => id !== targetId);
        await ctx.db
          .update(tickets)
          .set({ addedUserIds: nextAdded })
          .where(eq(tickets.id, ticketRow.id));

        await interaction.reply({
          content: `✅ Se retiró el acceso de <@${targetId}> a este canal.`,
          flags: MessageFlags.Ephemeral
        });
        await channel.send(`➖ <@${interaction.user.id}> quitó a <@${targetId}> de este ticket.`);

        const logEmbed = createNoriEmbed('Tickets Logs • Usuario quitado')
          .setTitle(`Ticket #${padded} — Usuario quitado`)
          .addFields(
            { name: 'Canal', value: `<#${channel.id}>`, inline: true },
            { name: 'Usuario quitado', value: `<@${targetId}>`, inline: true },
            { name: 'Por', value: `<@${interaction.user.id}>`, inline: true }
          );
        await ctx.logs.logTicket(guildId, logEmbed);
      }
      return true;
    }

    // 5. Confirmación de cierre -> transcripción HTML + `tickets logs` + copia DM silenciosa
    if (interaction.isModalSubmit() && interaction.customId === 'ticket:close:confirm') {
      if (!interaction.channelId) return false;
      await interaction.deferReply();
      const closeReason = interaction.fields.getTextInputValue('reason').trim();
      const [ticketRow] = await ctx.db
        .select()
        .from(tickets)
        .where(eq(tickets.channelId, interaction.channelId))
        .limit(1);

      if (!ticketRow) {
        await interaction.editReply('Este canal no corresponde a un ticket registrado.');
        return true;
      }

      const channel = interaction.channel as TextChannel;
      const settings = await ctx.guildRepo.getSettings(guildId);
      const cfg = await ctx.modules.getConfig<{ maxTranscriptMessages: number }>(guildId, 'tickets');
      const categoryMeta = getTicketCategoryMeta(ticketRow.category);
      const padded = String(ticketRow.ticketNumber).padStart(4, '0');
      const closedAt = new Date();

      const creatorUser = await ctx.client.users.fetch(ticketRow.creatorId).catch(() => null);
      const claimedUser = ticketRow.claimedBy
        ? await ctx.client.users.fetch(ticketRow.claimedBy).catch(() => null)
        : null;

      const messages = await fetchTranscriptMessages(
        channel,
        settings.ticketRoleId,
        settings.adminRoleId,
        cfg.maxTranscriptMessages || 500
      );

      const html = generateTicketTranscriptHtml({
        guildName: interaction.guild.name,
        channelName: channel.name,
        ticketNumber: ticketRow.ticketNumber,
        categoryLabel: categoryMeta.labelEs,
        creatorTag: creatorUser?.tag ?? ticketRow.creatorId,
        creatorId: ticketRow.creatorId,
        claimedByTag: claimedUser?.tag ?? ticketRow.claimedBy ?? null,
        closedByTag: interaction.user.tag,
        closeReason,
        createdAt: ticketRow.createdAt,
        closedAt,
        messages
      });

      const fileName = `ticket-${padded}-transcript.html`;
      const buffer = Buffer.from(html, 'utf8');

      await ctx.db
        .update(tickets)
        .set({
          status: 'closed',
          closedBy: interaction.user.id,
          closeReason,
          closedAt
        })
        .where(eq(tickets.id, ticketRow.id));

      // Bloquear escritura al creador
      await channel.permissionOverwrites
        .edit(ticketRow.creatorId, {
          ViewChannel: true,
          SendMessages: false
        })
        .catch(() => undefined);

      const summaryEmbed = createNoriEmbed('Tickets Logs • Cierre y Transcripción')
        .setTitle(`Ticket #${padded} cerrado`)
        .addFields(
          { name: 'Categoría', value: categoryMeta.labelEs, inline: true },
          { name: 'Abierto por', value: `${creatorUser?.tag ?? ticketRow.creatorId} (<@${ticketRow.creatorId}>)`, inline: true },
          { name: 'Atendido por', value: claimedUser ? `${claimedUser.tag} (<@${claimedUser.id}>)` : 'Sin reclamar', inline: true },
          { name: 'Cerrado por', value: `${interaction.user.tag} (<@${interaction.user.id}>)`, inline: true },
          { name: 'Fecha', value: `<t:${Math.floor(closedAt.getTime() / 1000)}:F>`, inline: true },
          { name: 'Motivo de cierre', value: closeReason }
        );

      // Enviar HTML + resumen al canal exclusivo `tickets logs`
      await ctx.logs.logTicket(guildId, summaryEmbed, [
        new AttachmentBuilder(buffer, { name: fileName })
      ]);

      // Enviar copia por DM al creador (manejo silencioso si los DMs están cerrados)
      if (creatorUser) {
        await creatorUser
          .send({
            content: `Tu ticket **#${padded}** en **${interaction.guild.name}** ha sido cerrado. Aquí tienes la transcripción completa:`,
            embeds: [summaryEmbed],
            files: [new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: fileName })]
          })
          .catch(() => undefined);
      }

      await interaction.editReply({
        content: `🔒 Ticket #${padded} cerrado. Transcripción HTML enviada a **tickets logs**.`,
        embeds: [summaryEmbed],
        components: [buildClosedTicketButtons()]
      });
      return true;
    }

    return false;
  }
};
