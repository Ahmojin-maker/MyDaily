import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  type KeyboardEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

interface Props {
  visible: boolean;
  onClose: () => void;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  backgroundColor?: string;
}

export const KeyboardAwareSheet: React.FC<Props> = ({
  visible,
  onClose,
  header,
  footer,
  children,
  backgroundColor = '#FFFFFF',
}) => {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const scrollOffsetRef = useRef<number>(0);

  const [kbHeightState, setKbHeightState] = useState<number>(0);
  const kbOffset = useSharedValue(0);

  const ensureFocusedInputVisible = useCallback(
    (activeKbHeight: number) => {
      if (activeKbHeight <= 0) return;
      const focused = TextInput.State?.currentlyFocusedInput?.();
      if (!focused || typeof (focused as any).measureInWindow !== 'function') return;

      setTimeout(() => {
        try {
          (focused as any).measureInWindow((_x: number, y: number, _w: number, h: number) => {
            if (!y && !h) return;
            const screenH = Dimensions.get('window').height;
            // Reserve space above keyboard (plus footer button if present)
            const footerGuard = footer ? 74 : 20;
            const visibleBottomLimit = screenH - activeKbHeight - footerGuard;
            const inputBottom = y + h;
            if (inputBottom > visibleBottomLimit && scrollRef.current) {
              const delta = inputBottom - visibleBottomLimit + 24;
              scrollRef.current.scrollTo({
                y: Math.max(0, scrollOffsetRef.current + delta),
                animated: true,
              });
            }
          });
        } catch {
          // Ignore transient measurement errors during unmount
        }
      }, 60);
    },
    [footer]
  );

  useEffect(() => {
    if (!visible) {
      kbOffset.value = 0;
      setKbHeightState(0);
      scrollOffsetRef.current = 0;
      return;
    }

    const extractKeyboardHeight = (e: KeyboardEvent): number => {
      const screenH = Dimensions.get('screen').height;
      const winH = Dimensions.get('window').height;
      const byScreenY =
        e.endCoordinates?.screenY != null
          ? Math.max(0, Math.max(screenH, winH) - e.endCoordinates.screenY)
          : 0;
      const rawH = Math.max(e.endCoordinates?.height || 0, byScreenY);
      return rawH > 40 ? rawH : 0;
    };

    const applyKb = (nextH: number, durationMs = 240) => {
      setKbHeightState(nextH);
      kbOffset.value = withTiming(nextH, {
        duration: Math.max(160, Math.min(durationMs, 320)),
        easing: Easing.out(Easing.cubic),
      });
      if (nextH > 0) {
        ensureFocusedInputVisible(nextH);
      }
    };

    // Check if keyboard is already open on mount (e.g. fast autoFocus)
    const initialMetrics = Keyboard.metrics?.();
    if (initialMetrics && initialMetrics.height > 40) {
      applyKb(initialMetrics.height, 180);
    }

    const subs =
      Platform.OS === 'ios'
        ? [
            Keyboard.addListener('keyboardWillChangeFrame', (e) => {
              const screenH = Dimensions.get('screen').height;
              const isHiding = e.endCoordinates.screenY >= screenH - 10;
              applyKb(isHiding ? 0 : extractKeyboardHeight(e), e.duration || 250);
            }),
            Keyboard.addListener('keyboardWillShow', (e) => {
              applyKb(extractKeyboardHeight(e), e.duration || 250);
            }),
            Keyboard.addListener('keyboardDidShow', (e) => {
              applyKb(extractKeyboardHeight(e), 180);
            }),
            Keyboard.addListener('keyboardWillHide', (e) => {
              applyKb(0, e.duration || 220);
            }),
          ]
        : [
            Keyboard.addListener('keyboardDidShow', (e) => {
              applyKb(e.endCoordinates?.height || 0, 200);
            }),
            Keyboard.addListener('keyboardDidHide', () => {
              applyKb(0, 180);
            }),
          ];

    return () => {
      subs.forEach((s) => s.remove());
    };
  }, [visible, kbOffset, ensureFocusedInputVisible]);

  const animatedContainerStyle = useAnimatedStyle(() => ({
    paddingBottom: kbOffset.value,
  }));

  const topSafe = Math.max(insets.top, 44);
  const bottomSafe = kbHeightState > 0 ? 14 : Math.max(insets.bottom, 16) + 12;
  const maxSheetHeight = Math.max(
    280,
    windowHeight - kbHeightState - topSafe - 10
  );

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        Keyboard.dismiss();
        onClose();
      }}
    >
      <Animated.View style={[styles.backdrop, animatedContainerStyle]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            Keyboard.dismiss();
            onClose();
          }}
        />
        <Animated.View
          entering={SlideInDown.duration(220).easing(Easing.out(Easing.cubic))}
          style={[
            styles.sheet,
            {
              backgroundColor,
              maxHeight: maxSheetHeight,
              paddingBottom: bottomSafe,
            },
          ]}
        >
          {/* Bottom overscroll/spring bounce skirt so Home Indicator never flashes dark gap */}
          <View
            pointerEvents="none"
            style={[styles.bottomSkirt, { backgroundColor }]}
          />

          <View style={styles.grabber} />

          {header ? <View style={styles.headerWrap}>{header}</View> : null}

          <ScrollView
            ref={scrollRef}
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
            }}
            onTouchEnd={() => {
              if (kbHeightState > 0) {
                ensureFocusedInputVisible(kbHeightState);
              }
            }}
          >
            {children}
          </ScrollView>

          {footer ? <View style={styles.footerWrap}>{footer}</View> : null}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.36)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    position: 'relative',
  },
  bottomSkirt: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -140,
    height: 142,
  },
  grabber: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#E4E4E7',
    alignSelf: 'center',
    marginBottom: 8,
  },
  headerWrap: {
    marginBottom: 10,
  },
  scrollArea: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    gap: 11,
    paddingBottom: 6,
  },
  footerWrap: {
    paddingTop: 10,
  },
});
