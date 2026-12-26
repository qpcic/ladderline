import { MessageFlags, type StringSelectMenuInteraction } from 'discord.js';
import { UserError, type Service } from '../core/service.ts';
import type { CommandLogger } from './commandLog.ts';
import { ACCOUNT_PREFIX, decodeAccountSwitch, runCommand } from './actions.ts';
import { editPayload } from './handlers.ts';

export { ACCOUNT_PREFIX };

/**
 * The "Switch account" dropdown under graph / recent / daily / weekly / profile / mmr / roles:
 * re-runs the same command, with the same options, for the picked linked account and edits the
 * message in place. Only the person who ran the command can switch it.
 */
export async function onAccountComponent(service: Service, i: StringSelectMenuInteraction, log: (m: string) => void, cmdLog?: CommandLogger) {
  const s = decodeAccountSwitch(i.customId);
  if (i.user.id !== s.callerId) {
    await i.reply({
      content: `Only <@${s.callerId}> can switch this. Run the command yourself to pick an account.`,
      flags: MessageFlags.Ephemeral,
      allowedMentions: { parse: [] },
    });
    return;
  }
  const puuid = i.values[0];
  if (!puuid) return;
  await i.deferUpdate();
  const started = Date.now();
  try {
    const reply = await runCommand(service, {
      name: s.name,
      callerId: s.callerId,
      targetUserId: s.userId === s.callerId ? undefined : s.userId,
      guildId: i.guildId,
      canManageGuild: true,
      style: '/',
      queue: s.queue,
      games: s.games,
      window: s.window,
      puuid,
    });
    await i.editReply(editPayload(reply));
    cmdLog?.({
      text: `${s.name} · switch account`,
      name: s.name,
      style: 'panel',
      userId: i.user.id,
      userName: i.user.username,
      guildId: i.guildId,
      channelId: i.channelId,
      ok: true,
      ms: Date.now() - started,
    });
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'Something went wrong switching accounts.';
    if (!(e instanceof UserError)) log(`account switch failed: ${(e as Error).message}`);
    await i.followUp({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
}
