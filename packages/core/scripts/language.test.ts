import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectSongLanguage } from '../src/lyrics/language';

test('song language follows the scripts in the lyrics', () => {
  const cases: [string, ReturnType<typeof detectSongLanguage>][] = [
    ['あたりはもう暗くなって\nドアは凍てついてるみたいだ', 'ja'],
    // Mostly English with a Japanese verse: still quizzable, so Japanese.
    ['Ladies and gentlemen\nin today’s world\n君の声が聞こえる', 'ja'],
    ['만약 이 세상이 전부\n누군가의 또 다른 꿈이었다면', 'ko'],
    // An English song with a few Hangul words.
    ["I don't wanna kill you\n하나 둘 셋", 'ko'],
    ['花園再沒有花朵\n在黃昏下墮', 'zh'],
    ['One last thing I beg you please\nJust before you go', 'en'],
    // Romaji can't be told apart from English by script.
    ['Zaratsuita kokoro ii wake nugisute', 'en'],
    ['Ровный бег моей судьбы', 'other'],
    ['(Daijobu นายโอเคมั๊ย)', 'other'],
    ['♪\n...', 'other'],
  ];
  for (const [text, language] of cases) assert.equal(detectSongLanguage(text), language, text);
});
