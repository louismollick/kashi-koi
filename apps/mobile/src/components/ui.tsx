import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';
import Animated, { Easing, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font } from '@/constants/theme';
import { PixelFrame } from './PixelFrame';
import { Icon } from './Icon';
import type { ComponentProps, ReactNode } from 'react';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';

/** The panel's rise as a sheet screen fades in: short, and easing out so it settles rather than stops. */
const sheetIn = SlideInDown.duration(220).easing(Easing.out(Easing.cubic));

/**
 * A bottom sheet screen (song menu, downloads, breakdown, edit line): the scrim, which closes it, over the screen
 * below, then the panel. The screen fades in (`transparentModal` in the root layout) while the panel slides up, so
 * the scrim never sweeps up the screen with a hard edge.
 */
export function Sheet({
  onClose,
  style,
  children,
}: {
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim }}>
      <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={{ flex: 1 }} />
      <Animated.View entering={sheetIn} style={style}>
        {children}
      </Animated.View>
    </View>
  );
}

/**
 * All app text. Rounded body type by default; `pixel` switches to the pixel face for titles, numbers and short labels.
 * `fontWeight` in `style` picks the face (see `font`). Pixel text defaults its lineHeight to its fontSize, which is
 * Jersey 15's whole line box, so a bigger pixel size never inherits the body's 21-point lineHeight.
 */
export function Label({
  children,
  muted = false,
  pixel = false,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  muted?: boolean;
  pixel?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const own: TextStyle | undefined = StyleSheet.flatten(style);
  const flat: TextStyle = StyleSheet.flatten([
    styles.text,
    muted && { color: colors.muted },
    pixel && { lineHeight: own?.fontSize ?? styles.text.fontSize },
    style,
  ]);
  return (
    <Text numberOfLines={numberOfLines} style={[flat, font(pixel ? 'pixel' : 'body', flat.fontWeight)]}>
      {children}
    </Text>
  );
}

/** Filled pixel button with a 44-point minimum tap target. Pressing dims it slightly. */
export function Button({
  children,
  onPress,
  fill = colors.slate,
  border,
  style,
  contentStyle,
  disabled = false,
  label,
}: {
  children: ReactNode;
  onPress: () => void;
  fill?: string;
  border?: string | null;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [style, { opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }]}
    >
      <PixelFrame fill={fill} border={border} contentStyle={[styles.button, contentStyle]}>
        {children}
      </PixelFrame>
    </Pressable>
  );
}

/**
 * Square icon control. Framed by default (transport, back, close); `plain` drops the
 * frame for icons that sit directly on a card, like the mini player's pause.
 */
export function IconButton({
  name,
  onPress,
  label,
  fill = colors.panel,
  border,
  color = colors.text,
  size = 44,
  iconScale = 0.55,
  plain = false,
  disabled = false,
}: {
  name: ComponentProps<typeof Icon>['name'];
  onPress: () => void;
  label: string;
  fill?: string;
  border?: string | null;
  color?: string;
  size?: number;
  iconScale?: number;
  plain?: boolean;
  disabled?: boolean;
}) {
  const icon = <Icon name={name} color={color} size={size * iconScale} />;
  const box = { width: size, height: size, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ opacity: disabled ? 0.45 : pressed ? 0.7 : 1 })}
    >
      {plain ? (
        <View style={box}>{icon}</View>
      ) : (
        <PixelFrame fill={fill} border={border ?? '#4b4d6a'} contentStyle={box}>
          {icon}
        </PixelFrame>
      )}
    </Pressable>
  );
}

/**
 * Pixel switch used for the quiz toggle and settings: a stepped track with a square knob that slides right and lights
 * green when on.
 */
export function PixelToggle({
  on,
  onPress,
  label,
  disabled = false,
}: {
  disabled?: boolean;
  on: boolean;
  onPress: () => void;
  label: string;
}) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      onPress={onPress}
      hitSlop={10}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <PixelFrame
        fill={on ? colors.greenDeep : '#2a2d4b'}
        border={on ? '#8af0c0' : '#4c4f7a'}
        steps={2}
        contentStyle={{
          width: 52,
          height: 30,
          paddingHorizontal: 7,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: on ? 'flex-end' : 'flex-start',
        }}
      >
        <View style={{ width: 16, height: 16, backgroundColor: on ? colors.green : 'rgba(255,255,255,0.4)' }} />
      </PixelFrame>
    </Pressable>
  );
}

/** Compact label with the shared contour, like Offline or Run complete. An `icon` leads the text in its `ink`. */
export function Tag({
  children,
  fill = colors.coral,
  ink = colors.text,
  icon,
}: {
  children: ReactNode;
  fill?: string;
  ink?: string;
  icon?: ComponentProps<typeof Icon>['name'];
}) {
  return (
    <PixelFrame
      fill={fill}
      border={null}
      contentStyle={[styles.row, { gap: 4, paddingLeft: icon ? 5 : 7, paddingRight: 7, paddingVertical: 2 }]}
    >
      {icon && <Icon name={icon} color={ink} size={14} />}
      <Label pixel style={{ fontSize: 14, color: ink }}>
        {children}
      </Label>
    </PixelFrame>
  );
}

/**
 * One full-width menu row: label left, detail or control right, divided by a hairline. Used by the song menu and
 * Settings. Without `onPress` it's a plain row, so VoiceOver reaches the control inside it.
 */
export function Row({
  label,
  detail,
  onPress,
  disabled = false,
  color = colors.text,
  children,
}: {
  label: string;
  detail?: string;
  onPress?: () => void;
  disabled?: boolean;
  color?: string;
  children?: ReactNode;
}) {
  const row = [styles.row, { minHeight: 52, borderTopWidth: 1, borderTopColor: colors.track }],
    content = (
      <>
        <Label style={{ flex: 1, fontSize: 16, color }}>{label}</Label>
        {detail && (
          <Label muted numberOfLines={1} style={{ fontSize: 14, maxWidth: '55%' }}>
            {detail}
          </Label>
        )}
        {children}
      </>
    );
  if (!onPress) return <View style={[row, { opacity: disabled ? 0.45 : 1 }]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      // The detail (last sync, progress, results) is read after the label.
      accessibilityValue={detail ? { text: detail } : undefined}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [row, { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

/** Pixel segmented control for a short list of choices, like Settings' answer time. */
export function Segmented<T>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 4 }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.label}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.7 : 1 })}
          >
            <PixelFrame
              fill={on ? colors.coral : colors.panel}
              border={on ? '#ff9aa5' : colors.track}
              contentStyle={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}
            >
              <Label pixel style={{ fontSize: 19, color: on ? colors.text : colors.muted }}>
                {option.label}
              </Label>
            </PixelFrame>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Section title on Settings and artist pages. */
export function SectionHeader({ title }: { title: string }) {
  return (
    <Label pixel style={{ fontSize: 27 }}>
      {title}
    </Label>
  );
}

/**
 * Small rectangular pixel button with a Jersey label: the Library's type filter, "All genres". `on` fills it coral.
 */
export function PixelButton({
  children,
  on = false,
  onPress,
  label,
  size = 17,
  grow,
}: {
  children: string;
  on?: boolean;
  onPress: () => void;
  label?: string;
  size?: number;
  /** Share a row's width in this proportion, with the label centered. */
  grow?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? children}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, flex: grow })}
    >
      <PixelFrame
        fill={on ? colors.coral : colors.panel}
        border={on ? colors.coralBorder : colors.track}
        steps={2}
        contentStyle={{ alignItems: grow ? 'center' : undefined, paddingHorizontal: 9, paddingVertical: 8 }}
      >
        <Label pixel style={{ fontSize: size, color: on ? colors.text : '#dfe0ee' }}>
          {children}
        </Label>
      </PixelFrame>
    </Pressable>
  );
}

/**
 * A plain text dropdown ("Recently played ▾"): the label and a chevron; tapping opens a sheet of the options. `active`
 * shows the label in coral, for a filter that narrows the list.
 */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  label,
  active = false,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const current = options.find((option) => option.value === value)?.label ?? '';
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current}`}
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={({ pressed }) => [styles.row, { gap: 2, opacity: pressed ? 0.7 : 1 }]}
      >
        <Label pixel style={{ fontSize: 19, color: active ? colors.coral : colors.text }}>
          {current}
        </Label>
        <Icon name="down" size={16} color={active ? colors.coral : colors.dim} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          accessibilityLabel="Close"
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
        >
          <View
            style={{
              maxHeight: '70%',
              backgroundColor: colors.bg,
              borderTopWidth: 2,
              borderTopColor: colors.track,
              paddingBottom: insets.bottom + 8,
            }}
          >
            <Label pixel style={{ fontSize: 22, color: colors.lavender, paddingHorizontal: 16, paddingTop: 14 }}>
              {label}
            </Label>
            <ScrollView contentContainerStyle={{ paddingVertical: 6 }}>
              {options.map((option) => {
                const on = option.value === value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      setOpen(false);
                      onChange(option.value);
                    }}
                    style={({ pressed }) => [
                      styles.row,
                      { minHeight: 46, paddingHorizontal: 16, opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    <Label pixel style={{ flex: 1, fontSize: 21, color: on ? colors.coral : colors.text }}>
                      {option.label}
                    </Label>
                    {on && <Icon name="check" size={20} color={colors.coral} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

/** Home's section title with its "More ▶" link on the right. */
export function Shelf({ title, more }: { title: string; more?: ReactNode }) {
  return (
    <View style={[styles.row, { paddingTop: 14, paddingBottom: 9 }]}>
      <Label pixel style={{ fontSize: 26 }}>
        {title}
      </Label>
      <View style={{ marginLeft: 'auto' }}>{more}</View>
    </View>
  );
}

export const styles = StyleSheet.create({
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  title: { color: colors.text, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  button: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  page: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 16 },
});
