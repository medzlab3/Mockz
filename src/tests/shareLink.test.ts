import { describe, expect, it } from 'vitest';
import {
  CLIENT_STEPS,
  DEFAULT_SHARE_OPTIONS,
  defaultWatermark,
  hashSharePassword,
  isShareExpired,
  roleCan,
  sanitizeShareOptions,
  shareGate,
  upsertValidation,
  validationSummary,
  verifySharePassword
} from '../space/shareLink';

describe('lien client enrichi (phase 6)', () => {
  it('assainit les options : rôle par défaut invité, champs vides à null', () => {
    expect(sanitizeShareOptions(undefined)).toEqual(DEFAULT_SHARE_OPTIONS);
    const opts = sanitizeShareOptions({
      role: 'reader',
      passwordHash: ' abc ',
      expiresAt: 'pas une date',
      watermark: '  CONFIDENTIEL ',
      webhookUrl: ' https://exemple.test/hook ',
      notifyEmail: 'studio@exemple.test'
    });
    expect(opts.role).toBe('reader');
    expect(opts.passwordHash).toBe('abc');
    expect(opts.expiresAt).toBeNull();
    expect(opts.watermark).toBe('CONFIDENTIEL');
    expect(opts.webhookUrl).toBe('https://exemple.test/hook');
    expect(opts.notifyEmail).toBe('studio@exemple.test');
    expect(sanitizeShareOptions({ role: 'inconnu' as never }).role).toBe('guest');
  });

  it('hache et vérifie le mot de passe sans le stocker en clair', () => {
    const hash = hashSharePassword('salon2027');
    expect(hash.startsWith('mz1:')).toBe(true);
    expect(hash).not.toContain('salon2027');
    expect(verifySharePassword('salon2027', hash)).toBe(true);
    expect(verifySharePassword('autre', hash)).toBe(false);
    expect(verifySharePassword('', null)).toBe(true);
    expect(hashSharePassword('salon2027')).toBe(hash);
  });

  it('détecte l’expiration et l’état du portail client', () => {
    const past = new Date(Date.now() - 60000).toISOString();
    const future = new Date(Date.now() + 86400000).toISOString();
    expect(isShareExpired({ ...DEFAULT_SHARE_OPTIONS, expiresAt: past })).toBe(true);
    expect(isShareExpired({ ...DEFAULT_SHARE_OPTIONS, expiresAt: future })).toBe(false);
    expect(shareGate({ ...DEFAULT_SHARE_OPTIONS, expiresAt: past })).toBe('expired');
    const locked = { ...DEFAULT_SHARE_OPTIONS, passwordHash: hashSharePassword('x'), expiresAt: future };
    expect(shareGate(locked)).toBe('password');
    expect(shareGate(locked, { unlocked: true })).toBe('ok');
    expect(shareGate(DEFAULT_SHARE_OPTIONS)).toBe('ok');
  });

  it('applique les rôles : lecteur en consultation, éditeur avec copie', () => {
    expect(roleCan('reader', 'view')).toBe(true);
    expect(roleCan('reader', 'comment')).toBe(false);
    expect(roleCan('reader', 'vote')).toBe(false);
    expect(roleCan('reader', 'validate')).toBe(false);
    expect(roleCan('reader', 'bat')).toBe(false);
    expect(roleCan('reader', 'copy')).toBe(false);
    expect(roleCan('guest', 'comment')).toBe(true);
    expect(roleCan('guest', 'vote')).toBe(true);
    expect(roleCan('guest', 'validate')).toBe(true);
    expect(roleCan('guest', 'bat')).toBe(true);
    expect(roleCan('guest', 'copy')).toBe(false);
    expect(roleCan('editor', 'comment')).toBe(true);
    expect(roleCan('editor', 'copy')).toBe(true);
    expect(roleCan(undefined, 'comment')).toBe(true);
  });

  it('gère la validation par étape (4 étapes, remplacement et ordre)', () => {
    expect(CLIENT_STEPS).toHaveLength(4);
    const at = '2026-12-29T10:00:00.000Z';
    let list = upsertValidation([], { step: 'amenager', author: 'Awa', validatedAt: at });
    list = upsertValidation(list, { step: 'espace', author: 'Awa', validatedAt: at });
    expect(list.map((v) => v.step)).toEqual(['espace', 'amenager']);
    list = upsertValidation(list, { step: 'espace', author: 'Kossi', validatedAt: '2026-12-29T11:00:00.000Z' });
    expect(list).toHaveLength(2);
    expect(list.find((v) => v.step === 'espace')?.author).toBe('Kossi');
    expect(validationSummary(list)).toEqual({ done: 2, total: 4 });
    expect(validationSummary(undefined)).toEqual({ done: 0, total: 4 });
  });

  it('compose le filigrane par défaut', () => {
    expect(defaultWatermark('Stand A', 'Client B')).toBe('Stand A · Client B');
    expect(defaultWatermark('Stand A')).toBe('Stand A');
    expect(defaultWatermark('', 'Client')).toBe('Mockz · Client');
  });
});
