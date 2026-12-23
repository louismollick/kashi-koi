import type { HomeNotice } from '@kashi-koi/core/data/libraryBrowse';
import { syncLibrary } from '@kashi-koi/core/navidrome/sync';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { View } from 'react-native';
import { colors } from '@/constants/theme';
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
    <View style={{ alignItems: 'flex-start', gap: 14, paddingVertical: 26 }}>
      <Label>{notice.text}</Label>
      {onPress && (
        <Button fill={colors.coral} border={colors.coralBorder} onPress={onPress}>
          <Label pixel style={{ fontSize: 22 }}>
            {action}
          </Label>
        </Button>
      )}
    </View>
  );
}
