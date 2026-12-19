import { and, eq } from 'drizzle-orm';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Events,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type GuildMember,
  type TextChannel
} from 'discord.js';
import { isGuildAdmin } from '../../core/context';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';
import { autoroleConfigs } from '../../db/schema';

const commands = [
  new SlashCommandBuilder()
    .setName('autorole')
    .setDescription('Configura autoroles de bienvenida y paneles de roles (desactivado por defecto)')
    .addSubcommand((sub) =>
      sub
        .setName('add-join')
        .setDescription('Asigna un rol automáticamente al entrar al servidor')
        .addRoleOption((o) => o.setName('rol').setDescription('Rol a asignar').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove-join')
        .setDescription('Quita un rol de bienvenida automática')
        .addRoleOption((o) => o.setName('rol').setDescription('Rol a quitar').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Publica un panel con botón para auto-asignar un rol')
        .addRoleOption((o) => o.setName('rol').setDescription('Rol elegible').setRequired(true))
        .addStringOption((o) => o.setName('etiqueta').setDescription('Texto del botón').setRequired(true))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .toJSON()
];

export const autorolesModule: BotModule = {
  key: 'autoroles',
  name: 'Autoroles',
  description: 'Roles automáticos al entrar al servidor y paneles de auto-asignación con botones. Desactivado por defecto.',
  defaultEnabled: false,
  defaultConfig: {},
  commands,
  register(ctx) {
    ctx.client.on(Events.GuildMemberAdd, async (member) => {
      if (!(await ctx.modules.isEnabled(member.guild.id, 'autoroles'))) return;
      const rows = await ctx.db
        .select()
        .from(autoroleConfigs)
        .where(and(eq(autoroleConfigs.guildId, member.guild.id), eq(autoroleConfigs.kind, 'join')));
      for (const row of rows) {
        await member.roles.add(row.roleId, 'Autorol de bienvenida').catch(() => undefined);
      }
    });
  },
  async handleCommand(interaction, ctx) {
    if (interaction.commandName !== 'autorole' || !interaction.guild) return false;
    const guildId = interaction.guild.id;
    const member = interaction.member as GuildMember | null;
    if (!member || !(await isGuildAdmin(member, ctx))) {
      await interaction.reply({ content: 'Solo administradores pueden gestionar autoroles.', flags: MessageFlags.Ephemeral });
      return true;
    }
    if (!(await ctx.modules.isEnabled(guildId, 'autoroles'))) {
      await interaction.reply({
        content: 'El módulo de autoroles está desactivado. Actívalo desde el Dashboard.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const sub = interaction.options.getSubcommand();
    const role = interaction.options.getRole('rol', true);

    if (sub === 'add-join') {
      await ctx.db.insert(autoroleConfigs).values({
        guildId,
        roleId: role.id,
        kind: 'join',
        label: role.name
      });
      await interaction.reply({
        content: `Autorol de bienvenida configurado: <@&${role.id}>.`,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (sub === 'remove-join') {
      await ctx.db
        .delete(autoroleConfigs)
        .where(
          and(
            eq(autoroleConfigs.guildId, guildId),
            eq(autoroleConfigs.roleId, role.id),
            eq(autoroleConfigs.kind, 'join')
          )
        );
      await interaction.reply({
        content: `Autorol de bienvenida eliminado: <@&${role.id}>.`,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (sub === 'panel') {
      const label = interaction.options.getString('etiqueta', true);
      const channel = interaction.channel as TextChannel | null;
      if (!channel || !('send' in channel)) {
        await interaction.reply({ content: 'Canal inválido.', flags: MessageFlags.Ephemeral });
        return true;
      }

      const embed = createNoriEmbed('Autoroles')
        .setTitle('Selección de Roles')
        .setDescription(`Pulsa el botón para añadir o quitar el rol <@&${role.id}>.`);
      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`autorole:toggle:${role.id}`)
          .setLabel(label.slice(0, 80))
          .setStyle(ButtonStyle.Primary)
      );
      const msg = await channel.send({ embeds: [embed], components: [row] });
      await ctx.db.insert(autoroleConfigs).values({
        guildId,
        roleId: role.id,
        kind: 'self',
        label,
        panelMessageId: msg.id
      });
      await interaction.reply({ content: 'Panel de autorol publicado.', flags: MessageFlags.Ephemeral });
      return true;
    }

    return true;
  },
  async handleComponent(interaction, ctx) {
    if (!interaction.isButton() || !interaction.customId.startsWith('autorole:toggle:') || !interaction.guild) {
      return false;
    }
    if (!(await ctx.modules.isEnabled(interaction.guild.id, 'autoroles'))) {
      await interaction.reply({ content: 'El módulo de autoroles está desactivado.', flags: MessageFlags.Ephemeral });
      return true;
    }
    const roleId = interaction.customId.replace('autorole:toggle:', '');
    const member = interaction.member as GuildMember;
    if (member.roles.cache.has(roleId)) {
      await member.roles.remove(roleId, 'Autorol quitado por usuario').catch(() => undefined);
      await interaction.reply({ content: `Se te quitó el rol <@&${roleId}>.`, flags: MessageFlags.Ephemeral });
    } else {
      await member.roles.add(roleId, 'Autorol asignado por usuario').catch(() => undefined);
      await interaction.reply({ content: `Se te asignó el rol <@&${roleId}>.`, flags: MessageFlags.Ephemeral });
    }
    return true;
  }
};
