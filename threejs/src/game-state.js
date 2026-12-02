export const ALCHEMY_CODE = '213';

const DEFAULT_DATA = Object.freeze({
  journalRead: false,
  alchemistLetterRead: false,
  hasSilverKey: false,
  vaultUnlocked: false,
  confessionRead: false,
  charlesDefeated: false,
  completed: false,
});

export class GameState {
  constructor(savedData = {}) {
    this.data = { ...DEFAULT_DATA, ...savedData };
    if (!this.data.alchemistLetterRead) this.data.vaultUnlocked = false;
    if (!this.data.hasSilverKey) this.data.vaultUnlocked = false;
  }

  readDocument(id) {
    if (id === 'journal') this.data.journalRead = true;
    if (id === 'letter') this.data.alchemistLetterRead = true;
    if (id === 'confession') this.data.confessionRead = true;
    return this.objective();
  }

  collectSilverKey() {
    this.data.hasSilverKey = true;
  }

  tryUnlockVault(code) {
    if (!this.data.alchemistLetterRead) return 'missing-letter';
    if (!this.data.hasSilverKey) return 'missing-key';
    if (String(code).trim() !== ALCHEMY_CODE) return 'wrong-code';
    this.data.vaultUnlocked = true;
    return 'unlocked';
  }

  defeatCharles() {
    this.data.charlesDefeated = true;
  }

  complete() {
    if (!this.data.charlesDefeated || !this.data.confessionRead) return false;
    this.data.completed = true;
    return true;
  }

  objective() {
    const d = this.data;
    if (d.completed) return 'Наследие принято.';
    if (!d.journalRead) return 'Найдите дневник отца в главном зале';
    if (!d.alchemistLetterRead) return 'Отыщите письмо алхимика в библиотеке';
    if (!d.hasSilverKey) return 'Найдите серебряный ключ в библиотеке';
    if (!d.vaultUnlocked) return 'Введите знак алхимика у запечатанной двери';
    if (!d.charlesDefeated) return 'Удерживайте Чарльза в луче фонаря';
    if (!d.confessionRead) return 'Прочитайте последнее признание рода';
    return 'Осмотрите родовую книгу';
  }

  toJSON() {
    return { ...this.data };
  }
}
