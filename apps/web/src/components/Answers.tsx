import { gapOf } from '@kashi-koi/core/lyrics/choices';
import type { Choice } from '@kashi-koi/core/types/domain';
import { colors } from '@kashi-koi/design/tokens';
import { Icon } from './Icon';
import { Button, Label } from './ui';

/**
 * Meaning Match choices as full-width pixel buttons, each with the key that picks it (1, 2, 3) at its right edge.
 * When the choices only differ in one phrase (a sentence with a quiz), each button holds just that phrase and the
 * sentence around it is shown once with a gap (see `GapSentence`). Otherwise each button holds a whole translation.
 * After an answer the right choice turns green with a check, and a picked decoy shows its reason.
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
    <div className="flex flex-col gap-2">
      {choices.map((choice, index) => {
        const correct = selected !== null && choice.correct;
        const wrong = selected === choice.text && !choice.correct;
        const label = gap ? (choice.parts.find((part) => part.marked)?.text ?? choice.text) : choice.text;
        return (
          <Button
            // Choices have no id; their order is fixed for a sentence.
            // biome-ignore lint/suspicious/noArrayIndexKey: positional list
            key={`${index}:${choice.text}`}
            label={label}
            onPress={() => onAnswer(choice.text)}
            fill={correct ? colors.greenDeep : wrong ? '#5c2632' : colors.panel}
            border={correct ? colors.green : wrong ? colors.red : colors.track}
            className={selected !== null && !correct && !wrong ? 'opacity-55' : undefined}
            contentClassName="min-h-[52px]! justify-start! gap-3 px-[14px]! py-2!"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <Label className={`block text-[17px] leading-[23px] ${gap ? 'line-clamp-2' : 'line-clamp-4'}`}>
                {label}
              </Label>
              {wrong && choice.reason && (
                <Label className="block text-[13px] leading-[18px]" style={{ color: colors.cream }}>
                  {choice.reason}
                </Label>
              )}
            </span>
            {correct ? (
              <Icon name="check" color={colors.green} size={22} />
            ) : (
              <Label pixel className="shrink-0 text-[18px]" style={{ color: colors.dim }}>
                {index + 1}
              </Label>
            )}
          </Button>
        );
      })}
    </div>
  );
}

/**
 * The right translation with the tested phrase blanked out, shown once above the phrase buttons. After an answer
 * the gap fills with the right phrase.
 */
export function GapSentence({ gap, answer }: { gap: { before: string; after: string }; answer?: string }) {
  return (
    <Label className="block text-[17px] leading-[26px]">
      {gap.before}
      {answer === undefined ? (
        <span
          role="img"
          aria-label="blank"
          className="inline-block h-[1em] w-[110px] border-b-2 border-coral align-bottom"
        />
      ) : (
        <span className="text-green underline decoration-green">{answer}</span>
      )}
      {gap.after}
    </Label>
  );
}
