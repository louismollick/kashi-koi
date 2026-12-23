import type { HomeNotice } from '@kashi-koi/core/data/libraryBrowse';
import { syncLibrary } from '@kashi-koi/core/navidrome/sync';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { colors } from '@kashi-koi/design/tokens';
import { Button, Label } from './ui';

/** Stands in for Home's shelves when there is nothing to show: what happened, and the button that fixes it. */
export function Notice({ notice }: { notice: HomeNotice }) {
  const [action, onPress] =
    notice.kind === 'error'
      ? ['Try again', () => void syncLibrary()]
      : notice.clear
        ? ['All songs', () => settingsStore.getState().setLibraryLanguage(null)]
        : [];
  return (
    <div
      role={notice.kind === 'error' ? 'alert' : undefined}
      className="flex flex-col items-start gap-[14px] py-[26px]"
    >
      <Label>{notice.text}</Label>
      {onPress && (
        <Button fill={colors.coral} border={colors.coralBorder} onPress={onPress}>
          <Label pixel className="text-[22px]">
            {action}
          </Label>
        </Button>
      )}
    </div>
  );
}
