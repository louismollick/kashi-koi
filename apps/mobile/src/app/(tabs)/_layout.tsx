import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { colors } from '@/constants/theme';

/** Native tab navigator with the shared mini player above its custom bar. */
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      // Tabs stay attached once opened. With the cross-fade below, a detached tab coming back (Library, with its
      // nested stack) sometimes stayed invisible, leaving a black page under the tab bar.
      detachInactiveScreens={false}
      // A quick cross-fade with a slight slide (150 ms), instead of a hard cut between tabs.
      screenOptions={{ headerShown: false, animation: 'shift', sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="(home)" options={{ title: 'Home' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="review" options={{ title: 'Review' }} />
    </Tabs>
  );
}
