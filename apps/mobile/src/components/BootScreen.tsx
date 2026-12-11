import { Image } from 'expo-image';
import { View } from 'react-native';
import { colors } from '@/constants/theme';
import { PixelSpinner } from './PixelSpinner';

/**
 * What the app shows while it loads settings, the saved library, fonts and audio: the native launch screen's logo, in
 * the same place, with the pixel spinner under it. No text, since the fonts may not have loaded yet.
 */
export function BootScreen() {
  return (
    <View
      accessibilityLabel="Loading"
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}
    >
      <Image
        source={require('../../assets/kashikoi-logo.png')}
        style={{ width: 240, height: 80 }}
        contentFit="contain"
        accessibilityLabel="Kashi-Koi!"
      />
      <View style={{ position: 'absolute', top: '50%', marginTop: 68 }}>
        <PixelSpinner size={8} />
      </View>
    </View>
  );
}
