import test from 'node:test';
import assert from 'node:assert/strict';
import { ALCHEMY_CODE, GameState } from '../src/game-state.js';

test('new game starts with the first journal objective', () => {
  const game = new GameState();
  assert.equal(game.objective(), 'Найдите дневник отца в главном зале');
  assert.equal(game.data.vaultUnlocked, false);
});

test('the vault requires both the letter and the silver key', () => {
  const game = new GameState();
  assert.equal(game.tryUnlockVault(ALCHEMY_CODE), 'missing-letter');
  game.readDocument('letter');
  assert.equal(game.tryUnlockVault(ALCHEMY_CODE), 'missing-key');
  game.collectSilverKey();
  assert.equal(game.tryUnlockVault('123'), 'wrong-code');
  assert.equal(game.tryUnlockVault(ALCHEMY_CODE), 'unlocked');
  assert.equal(game.data.vaultUnlocked, true);
});

test('the ending can only be completed after defeating Charles and reading the confession', () => {
  const game = new GameState();
  assert.equal(game.complete(), false);
  game.defeatCharles();
  assert.equal(game.complete(), false);
  game.readDocument('confession');
  assert.equal(game.complete(), true);
  assert.equal(game.objective(), 'Наследие принято.');
});

test('saved progress is restored and incomplete prerequisites cannot open the vault', () => {
  const restored = new GameState({ hasSilverKey: true, vaultUnlocked: true });
  assert.equal(restored.data.vaultUnlocked, false);
  const valid = new GameState({ journalRead: true, alchemistLetterRead: true, hasSilverKey: true, vaultUnlocked: true });
  assert.equal(valid.data.vaultUnlocked, true);
  assert.equal(valid.objective(), 'Удерживайте Чарльза в луче фонаря');
});

test('reading an unrelated document does not grant story progress', () => {
  const game = new GameState();
  game.readDocument('unknown');
  assert.equal(game.data.journalRead, false);
  assert.equal(game.data.alchemistLetterRead, false);
});
