import type { BotModule } from '../core/module';
import { assistantModule } from './assistant';
import { automodModule } from './automod';
import { boostModule } from './boost';
import { gameServerStatusModule } from './extensions/gameServerStatus';
import { minigamesModule } from './extensions/minigames';
import { streamAlertsModule } from './extensions/streamAlerts';
import { levelsModule } from './levels';
import { logsModule } from './logs';
import { moderationModule } from './moderation';
import { musicModule } from './music';
import { autorolesModule } from './roles/autoroles';
import { tempRolesModule } from './roles/tempRoles';
import { rulesModule } from './rules';
import { ticketsModule } from './tickets';
import { joinToCreateModule } from './voice';
import { welcomeModule } from './welcome';

export const ALL_MODULES: BotModule[] = [
  logsModule,
  moderationModule,
  automodModule,
  ticketsModule,
  rulesModule,
  welcomeModule,
  boostModule,
  levelsModule,
  joinToCreateModule,
  assistantModule,
  autorolesModule,
  tempRolesModule,
  musicModule,
  streamAlertsModule,
  gameServerStatusModule,
  minigamesModule
];
