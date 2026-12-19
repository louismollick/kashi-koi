import { Stack } from 'expo-router';
import { colors } from '@/constants/theme';

/** Home's pages (mixes) push within the tab, like Library's, so Back returns to Home and the tabs stay visible. */
export default function HomeLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
