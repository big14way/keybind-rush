import { describe, expect, it, vi } from 'vitest';
import { ANYWHERE, cleanName, fold, isRude, NAME_LIMIT, safeName, WHOLE } from '../src/callsign.ts';

describe('callsign names', () => {
  it('cleans names with the same rule and limit as the name screen', () => {
    expect(NAME_LIMIT).toBe(12);
    expect(cleanName('  ab-c_12!é  ')).toBe('AB-C_12');
    expect(cleanName('x'.repeat(20))).toBe('X'.repeat(NAME_LIMIT));
    expect(cleanName('!@#$')).toBe('');
  });

  it('folds common digit substitutions and removes everything but letters', () => {
    expect(fold('p0l1c3-4 5_7.8 2 6 9')).toBe('POLICEASTB');
    expect(fold('')).toBe('');
  });

  it('exports the configured word lists', () => {
    expect(ANYWHERE).toEqual([
      'FUCK', 'SHIT', 'BITCH', 'CUNT', 'NIGGER', 'NIGGA', 'FAGGOT', 'WHORE', 'PUSSY', 'DICKHEAD', 'ASSHOLE', 'BASTARD',
      'HITLER', 'PENIS', 'VAGINA', 'WANKER', 'SLUT', 'RETARD', 'TWAT', 'JIZZ', 'KKK',
    ]);
    expect(WHOLE).toEqual([
      'ASS', 'COCK', 'FAG', 'CUM', 'TIT', 'TITS', 'SEX', 'RAPE', 'RAPIST', 'ANAL', 'ANUS', 'HOE', 'PISS', 'KYS', 'NIG',
      'NAZI', 'PORN', 'PORNO', 'PEDO',
    ]);
  });

  it('refuses words from both lists, regardless of case', () => {
    for (const word of ANYWHERE) expect(isRude(word)).toBe(true);
    for (const word of WHOLE) expect(isRude(word)).toBe(true);
    expect(isRude('fUcK')).toBe(true);
    expect(isRude('sEx')).toBe(true);
  });

  it('finds digit substitutions and words spread across separators', () => {
    for (const name of ['5H1T', 'A55', 'N1GGA', 'F U C K', 'A-S-S', 'F_U_C_K']) {
      expect(isRude(name), name).toBe(true);
    }
  });

  it('ignores parts without letters and does not collapse joined WHOLE spellings to one letter', () => {
    for (const name of ['717', '455', '7175', 'PLAYER 717', 'TEAM 455', '7 1 7', 'ANNA L', '1337', '2026']) {
      expect(isRude(name), name).toBe(false);
    }
  });

  it('continues refusing digit substitutions and rude words in letter-containing parts', () => {
    for (const name of ['A55', '5H1T', 'T1T', 'F U C K', 'A-S-S', 'ASSSS', 'TITT', 'PLAYER A55', 'TEAM 5H1T']) {
      expect(isRude(name), name).toBe(true);
    }
  });

  it('detects repeated-letter spellings and words inside longer names', () => {
    for (const name of ['FUUUCK', 'SHIIIT', 'ASSSS', 'BITTCH', 'MYFUCKINGNAME']) {
      expect(isRude(name), name).toBe(true);
    }
  });

  it('does not reject innocent whole-word substrings', () => {
    for (const name of [
      'CLASSIC', 'PEACOCK', 'GRAPE', 'TORPEDO', 'BENAZIR', 'THERAPIST', 'NIGEL', 'SUSSEX', 'PASS', 'AS', 'NIGER',
      'HANCOCK', 'DOCUMENT', 'ANALYST', 'SHOE', 'TITAN', 'GWILL', 'ADA', 'PLAYER 1', '',
    ]) {
      expect(isRude(name), name).toBe(false);
    }
  });

  it('matches extra words anywhere after folding and ignores extras shorter than three letters', () => {
    expect(isRude('COOL B4DGE', ['B4D'])).toBe(true);
    expect(isRude('PASS', ['S'])).toBe(false);
    expect(isRude('PLAYER', ['ab-'])).toBe(false);
  });

  it('returns a cleaned acceptable name without calling the fallback', () => {
    const fallback = vi.fn(() => 'RANDOM-CALLSIGN');
    expect(safeName('  guest_7! ', [], fallback)).toBe('GUEST_7');
    expect(fallback).not.toHaveBeenCalled();
  });

  it('calls the fallback once for an empty or rude name', () => {
    const fallback = vi.fn(() => 'RANDOM-CALLSIGN');
    expect(safeName('   ', [], fallback)).toBe('RANDOM-CALLSIGN');
    expect(fallback).toHaveBeenCalledTimes(1);
    fallback.mockClear();
    expect(safeName('FUCK', [], fallback)).toBe('RANDOM-CALLSIGN');
    expect(fallback).toHaveBeenCalledTimes(1);
  });
});