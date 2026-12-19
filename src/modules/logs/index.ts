import { Events } from 'discord.js';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';

function truncate(text: string | null | undefined, max = 900): string {
  if (!text || text.trim().length === 0) return '*(vacío)*';
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

export const logsModule: BotModule = {
  key: 'logs',
  name: 'Doble Sistema de Logs',
  description: 'Registra eventos del servidor en el canal general de logs y mantiene un canal exclusivo para tickets.',
  defaultEnabled: true,
  defaultConfig: {
    logMessageEdits: true,
    logMessageDeletes: true,
    logMemberEvents: true,
    logRoleEvents: true,
    logChannelEvents: true,
    logVoiceEvents: true
  },
  commands: [],
  register(ctx) {
    const { client, modules, logs } = ctx;

    client.on(Events.MessageUpdate, async (oldMsg, newMsg) => {
      if (!newMsg.guild || newMsg.author?.bot) return;
      if (!(await modules.isEnabled(newMsg.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logMessageEdits: boolean }>(newMsg.guild.id, 'logs');
      if (!cfg.logMessageEdits) return;
      if (oldMsg.content === newMsg.content) return;

      const embed = createNoriEmbed('Logs • Mensaje editado')
        .setTitle('Mensaje editado')
        .addFields(
          { name: 'Autor', value: newMsg.author ? `${newMsg.author.tag} (<@${newMsg.author.id}>)` : 'Desconocido', inline: true },
          { name: 'Canal', value: `<#${newMsg.channelId}>`, inline: true },
          { name: 'Antes', value: truncate(oldMsg.content) },
          { name: 'Después', value: truncate(newMsg.content) }
        );
      await logs.logGeneral(newMsg.guild.id, embed);
    });

    client.on(Events.MessageDelete, async (msg) => {
      if (!msg.guild || msg.author?.bot) return;
      if (!(await modules.isEnabled(msg.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logMessageDeletes: boolean }>(msg.guild.id, 'logs');
      if (!cfg.logMessageDeletes) return;

      const embed = createNoriEmbed('Logs • Mensaje borrado')
        .setTitle('Mensaje eliminado')
        .addFields(
          { name: 'Autor', value: msg.author ? `${msg.author.tag} (<@${msg.author.id}>)` : 'Desconocido', inline: true },
          { name: 'Canal', value: `<#${msg.channelId}>`, inline: true },
          { name: 'Contenido', value: truncate(msg.content) }
        );
      await logs.logGeneral(msg.guild.id, embed);
    });

    client.on(Events.GuildMemberAdd, async (member) => {
      if (!(await modules.isEnabled(member.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logMemberEvents: boolean }>(member.guild.id, 'logs');
      if (!cfg.logMemberEvents) return;

      const createdTs = Math.floor(member.user.createdTimestamp / 1000);
      const embed = createNoriEmbed('Logs • Entrada')
        .setTitle('Miembro se unió al servidor')
        .setThumbnail(member.user.displayAvatarURL())
        .addFields(
          { name: 'Usuario', value: `${member.user.tag} (<@${member.id}>)`, inline: true },
          { name: 'Cuenta creada', value: `<t:${createdTs}:R>`, inline: true },
          { name: 'Total miembros', value: `${member.guild.memberCount}`, inline: true }
        );
      await logs.logGeneral(member.guild.id, embed);
    });

    client.on(Events.GuildMemberRemove, async (member) => {
      if (!(await modules.isEnabled(member.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logMemberEvents: boolean }>(member.guild.id, 'logs');
      if (!cfg.logMemberEvents) return;

      const embed = createNoriEmbed('Logs • Salida')
        .setTitle('Miembro salió del servidor')
        .addFields(
          { name: 'Usuario', value: `${member.user?.tag ?? member.id} (<@${member.id}>)`, inline: true },
          { name: 'Total miembros', value: `${member.guild.memberCount}`, inline: true }
        );
      await logs.logGeneral(member.guild.id, embed);
    });

    client.on(Events.GuildRoleCreate, async (role) => {
      if (!(await modules.isEnabled(role.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logRoleEvents: boolean }>(role.guild.id, 'logs');
      if (!cfg.logRoleEvents) return;

      const embed = createNoriEmbed('Logs • Rol creado')
        .setTitle('Rol creado')
        .addFields(
          { name: 'Rol', value: `${role.name} (<@&${role.id}>)`, inline: true },
          { name: 'ID', value: role.id, inline: true }
        );
      await logs.logGeneral(role.guild.id, embed);
    });

    client.on(Events.GuildRoleDelete, async (role) => {
      if (!(await modules.isEnabled(role.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logRoleEvents: boolean }>(role.guild.id, 'logs');
      if (!cfg.logRoleEvents) return;

      const embed = createNoriEmbed('Logs • Rol eliminado')
        .setTitle('Rol eliminado')
        .addFields(
          { name: 'Rol', value: role.name, inline: true },
          { name: 'ID', value: role.id, inline: true }
        );
      await logs.logGeneral(role.guild.id, embed);
    });

    client.on(Events.GuildRoleUpdate, async (oldRole, newRole) => {
      if (!(await modules.isEnabled(newRole.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logRoleEvents: boolean }>(newRole.guild.id, 'logs');
      if (!cfg.logRoleEvents) return;
      if (oldRole.name === newRole.name && oldRole.hexColor === newRole.hexColor) return;

      const embed = createNoriEmbed('Logs • Rol actualizado')
        .setTitle('Rol actualizado')
        .addFields(
          { name: 'Rol', value: `<@&${newRole.id}>`, inline: true },
          { name: 'Nombre', value: `${oldRole.name} → ${newRole.name}`, inline: true },
          { name: 'Color', value: `${oldRole.hexColor} → ${newRole.hexColor}`, inline: true }
        );
      await logs.logGeneral(newRole.guild.id, embed);
    });

    client.on(Events.ChannelCreate, async (channel) => {
      if (!('guild' in channel) || !channel.guild) return;
      if (!(await modules.isEnabled(channel.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logChannelEvents: boolean }>(channel.guild.id, 'logs');
      if (!cfg.logChannelEvents) return;

      const embed = createNoriEmbed('Logs • Canal creado')
        .setTitle('Canal creado')
        .addFields(
          { name: 'Canal', value: `<#${channel.id}> (${channel.name})`, inline: true },
          { name: 'ID', value: channel.id, inline: true }
        );
      await logs.logGeneral(channel.guild.id, embed);
    });

    client.on(Events.ChannelDelete, async (channel) => {
      if (!('guild' in channel) || !channel.guild) return;
      if (!(await modules.isEnabled(channel.guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logChannelEvents: boolean }>(channel.guild.id, 'logs');
      if (!cfg.logChannelEvents) return;

      const embed = createNoriEmbed('Logs • Canal eliminado')
        .setTitle('Canal eliminado')
        .addFields(
          { name: 'Nombre', value: channel.name ?? 'desconocido', inline: true },
          { name: 'ID', value: channel.id, inline: true }
        );
      await logs.logGeneral(channel.guild.id, embed);
    });

    client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
      const guild = newState.guild ?? oldState.guild;
      if (!guild) return;
      if (!(await modules.isEnabled(guild.id, 'logs'))) return;
      const cfg = await modules.getConfig<{ logVoiceEvents: boolean }>(guild.id, 'logs');
      if (!cfg.logVoiceEvents) return;

      const member = newState.member ?? oldState.member;
      if (!member || member.user.bot) return;

      if (!oldState.channelId && newState.channelId) {
        const embed = createNoriEmbed('Logs • Voz')
          .setTitle('Entrada a canal de voz')
          .addFields(
            { name: 'Usuario', value: `${member.user.tag} (<@${member.id}>)`, inline: true },
            { name: 'Canal', value: `<#${newState.channelId}>`, inline: true }
          );
        await logs.logGeneral(guild.id, embed);
      } else if (oldState.channelId && !newState.channelId) {
        const embed = createNoriEmbed('Logs • Voz')
          .setTitle('Salida de canal de voz')
          .addFields(
            { name: 'Usuario', value: `${member.user.tag} (<@${member.id}>)`, inline: true },
            { name: 'Canal', value: `<#${oldState.channelId}>`, inline: true }
          );
        await logs.logGeneral(guild.id, embed);
      } else if (oldState.channelId && newState.channelId && oldState.channelId !== newState.channelId) {
        const embed = createNoriEmbed('Logs • Voz')
          .setTitle('Cambio de canal de voz')
          .addFields(
            { name: 'Usuario', value: `${member.user.tag} (<@${member.id}>)`, inline: true },
            { name: 'Desde', value: `<#${oldState.channelId}>`, inline: true },
            { name: 'Hacia', value: `<#${newState.channelId}>`, inline: true }
          );
        await logs.logGeneral(guild.id, embed);
      }
    });
  }
};
