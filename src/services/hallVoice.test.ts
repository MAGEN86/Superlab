import { describe, expect, it } from 'vitest';
import { HALL_QUESTIONS, HALL_QUESTION_SPEECH_HE } from '../data/hallQuestions';
import { translate, type MessageKey } from '../i18n';
import { questionSpeechText, questionVersion, textPrint } from './hallVoice';

describe('🦉 פרופסור ינשופי reads the battle questions', () => {
  it('the Hebrew read with niqqud has exactly the letters shown on screen', () => {
    for (const q of HALL_QUESTIONS) {
      const pointed = HALL_QUESTION_SPEECH_HE[q.id];
      expect(pointed).toMatch(/[ְ-ׂ]/); // it has niqqud
      expect(pointed.replace(/[֑-ׇ]/g, '')).toBe(translate('he', `duel.q.${q.id}` as MessageKey));
    }
  });

  it('English is read as shown', () => {
    expect(questionSpeechText('city', 'en')).toBe(translate('en', 'duel.q.city'));
  });

  it('a recording version follows the voice and the words', () => {
    expect(textPrint('abc')).toBe(textPrint('abc'));
    expect(textPrint('abc')).not.toBe(textPrint('abd'));
    expect(questionVersion('Sadaltager', 'battle', 'he')).toMatch(/^Sadaltager\.[a-z0-9]+$/);
    expect(questionVersion('Sadaltager', 'battle', 'he')).not.toBe(questionVersion('Puck', 'battle', 'he'));
    expect(questionVersion('Sadaltager', 'battle', 'he')).not.toBe(questionVersion('Sadaltager', 'battle', 'en'));
  });
});
