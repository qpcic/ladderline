import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.ts';

const GUILD = '1173053793131307008';

test('$pts in the climb server shows PoianecTheBeast#EUW progress to Diamond IV', () => {
  const { service } = setup();
  const repo = service['repo'];
  repo.upsertPlayer({ puuid: 'poi', platform: 'euw1', gameName: 'PoianecTheBeast', tagLine: 'EUW', lastMatchCheck: 0 });
  repo.putSnapshot({ puuid: 'poi', queue_type: 'RANKED_SOLO_5x5', tier: 'EMERALD', division: 'II', lp: 50, wins: 10, losses: 8, taken_at: 0 });
  const r = service.bets.pointsReply(GUILD, 'u1');
  const f = r.embed.fields!.find((x) => x.name.includes('PoianecTheBeast'))!;
  assert.ok(f, 'climb field shown');
  // Emerald IV 0 → Diamond IV 0 is 400 LP; Emerald II 50 is 250 in: 63%, 150 LP to go
  assert.match(f.value, /63%/);
  assert.match(f.value, /150 LP\*\* to go/);
});

test('$pts in other servers has no climb field', () => {
  const { service } = setup();
  const r = service.bets.pointsReply('g1', 'u1');
  assert.equal(
    (r.embed.fields ?? []).some((x) => x.name.includes('PoianecTheBeast')),
    false,
  );
});
