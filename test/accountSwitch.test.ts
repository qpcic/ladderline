import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.ts';
import { ACCOUNT_PREFIX, decodeAccountSwitch, runCommand } from '../src/discord/actions.ts';

const rank = [{ queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'II', lp: 50, wins: 10, losses: 10 }];
const base = { callerId: 'u1', guildId: 'g1', canManageGuild: true, style: '/' } as const;
type Row = { components: { custom_id: string; options: { value: string; default?: boolean }[] }[] };
const switcher = (rows: object[] | undefined) => (rows as Row[] | undefined)?.flatMap((r) => r.components).find((c) => c.custom_id?.startsWith(ACCOUNT_PREFIX));

test('profile with two linked accounts gets a Switch account dropdown; one account gets none', async () => {
  const { mock, service } = setup();
  const a = mock.addAccount('Alpha', 'EUW', 'EUW1', rank);
  const b = mock.addAccount('Bravo', 'EUW', 'EUW1', rank);
  await service.linkUser('u1', 'EUW', 'Alpha#EUW');
  assert.equal(switcher((await runCommand(service, { ...base, name: 'profile' })).components), undefined);

  await service.linkUser('u1', 'EUW', 'Bravo#EUW');
  const r = await runCommand(service, { ...base, name: 'profile' });
  const menu = switcher(r.components)!;
  assert.ok(menu, 'dropdown shown');
  assert.deepEqual(
    menu.options.map((o) => o.value),
    [a.puuid, b.puuid],
  );
  assert.equal(menu.options.find((o) => o.default)!.value, a.puuid, 'the main account is selected');

  // picking the second account re-runs the command for it
  const s = decodeAccountSwitch(menu.custom_id);
  assert.equal(s.name, 'profile');
  const r2 = await runCommand(service, { ...base, name: s.name, puuid: b.puuid });
  assert.equal(switcher(r2.components)!.options.find((o) => o.default)!.value, b.puuid);
});

test('no dropdown for a Riot ID lookup', async () => {
  const { mock, service } = setup();
  mock.addAccount('Alpha', 'EUW', 'EUW1', rank);
  mock.addAccount('Bravo', 'EUW', 'EUW1', rank);
  await service.linkUser('u1', 'EUW', 'Alpha#EUW');
  await service.linkUser('u1', 'EUW', 'Bravo#EUW');
  const r = await runCommand(service, { ...base, name: 'profile', riotId: 'Bravo#EUW', region: 'EUW' });
  assert.equal(switcher(r.components), undefined);
});
