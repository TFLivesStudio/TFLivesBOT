import type { Client, GuildMember } from 'discord.js';
import { PermissionFlagsBits } from 'discord.js';
import type { EnvConfig } from '../config/env';
import type { Database } from '../db/client';
import type { GuildRepository } from '../db/repositories/guildRepo';
import type { LogService } from '../modules/logs/logService';
import type { ModuleManager } from './module';

export interface BotContext {
  env: EnvConfig;
  client: Client;
  db: Database;
  guildRepo: GuildRepository;
  modules: ModuleManager;
  logs: LogService;
  startedAt: Date;
}

export async function isGuildAdmin(member: GuildMember, ctx: BotContext): Promise<boolean> {
  if (member.id === member.guild.ownerId) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const settings = await ctx.guildRepo.getSettings(member.guild.id);
  if (settings.adminRoleId && member.roles.cache.has(settings.adminRoleId)) {
    return true;
  }
  return false;
}

export async function isTicketStaff(member: GuildMember, ctx: BotContext): Promise<boolean> {
  if (await isGuildAdmin(member, ctx)) return true;
  const settings = await ctx.guildRepo.getSettings(member.guild.id);
  if (settings.ticketRoleId && member.roles.cache.has(settings.ticketRoleId)) {
    return true;
  }
  return false;
}
