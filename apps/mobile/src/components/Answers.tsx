import { View } from 'react-native';
import { colors } from '@/constants/theme';
import { gapOf } from '@kashi-koi/core/lyrics/choices';
import type { Choice } from '@kashi-koi/core/types/domain';
import { Icon } from './Icon';
import { Button, Label } from './ui';

/**
 * Meaning Match choices as full-width pixel buttons, each numbered at its right edge. When the choices only differ in
 * one phrase (a sentence with a quiz), each button holds just that phrase and the sentence around it is shown once
 * with a gap (see `GapSentence`). Otherwise each button holds a whole translation. After an answer the right choice
 * turns green with a check, and a picked decoy shows its reason.
 */
export function Answers({
  choices,
  selected,
  onAnswer,
}: {
  choices: Choice[];
  selected: string | null;
  onAnswer: (choice: string) => void;
}) {
  const gap = gapOf(choices);
  return (
    <View style={{ gap: 8 }}>
      {choices.map((choice, index) => {
        const correct = selected !== null && choice.correct;
        const wrong = selected === choice.text && !choice.correct;
        const label = gap ? (choice.parts.find((part) => part.marked)?.text ?? choice.text) : choice.text;
        return (
          <Button
            key={`${index}:${choice.text}`}
            label={label}
            onPress={() => onAnswer(choice.text)}
            fill={correct ? colors.greenDeep : wrong ? '#5c2632' : colors.panel}
            border={correct ? colors.green : wrong ? colors.red : colors.track}
            style={{ opacity: selected !== null && !correct && !wrong ? 0.55 : 1 }}
            contentStyle={{ minHeight: 52, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'stretch' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Label numberOfLines={gap ? 2 : 4} style={{ fontSize: 17, lineHeight: 23 }}>
                  {label}
                </Label>
                {wrong && choice.reason && (
                  <Label style={{ fontSize: 13, lineHeight: 18, color: colors.cream }}>{choice.reason}</Label>
                )}
              </View>
              {correct ? (
                <Icon name="check" color={colors.green} size={22} />
              ) : (
                <Label pixel style={{ fontSize: 18, color: colors.dim }}>
                  {index + 1}
                </Label>
              )}
            </View>
          </Button>
        );
      })}
    </View>
  );
}

/**
 * The right translation with the tested phrase blanked out, shown once above the phrase buttons. After an answer
 * the gap fills with the right phrase.
 */
export function GapSentence({ gap, answer }: { gap: { before: string; after: string }; answer?: string }) {
  return (
    <Label style={{ fontSize: 17, lineHeight: 26 }}>
      {gap.before}
      <Label
        style={{
          fontSize: 17,
          lineHeight: 26,
          color: answer ? colors.green : colors.coral,
          textDecorationLine: 'underline',
          textDecorationColor: answer ? colors.green : colors.coral,
        }}
      >
        {answer ?? ' '.repeat(14)}
      </Label>
      {gap.after}
    </Label>
  );
}
