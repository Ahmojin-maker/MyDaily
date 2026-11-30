import React, { useEffect, useState } from 'react';
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import {
  GlassContainer,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

export type NavTabKey = 'today' | 'todos' | 'run' | 'subs' | 'health';

interface TabConfig {
  key: NavTabKey;
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
  badgeCount?: number;
  activeTint?: string;
}

interface Props {
  activeTab: NavTabKey;
  onSelectTab: (tab: NavTabKey) => void;
  eventsCount: number;
  incompleteCount: number;
  dueSubsCount?: number;
}

const SPRING_CONFIG = {
  damping: 21,
  stiffness: 290,
  mass: 0.72,
};

const TabButtonItem: React.FC<{
  item: TabConfig;
  isActive: boolean;
  onPress: () => void;
}> = ({ item, isActive, onPress }) => {
  const iconScale = useSharedValue(isActive ? 1.08 : 1);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    iconScale.value = withSpring(isActive ? 1.1 : 1, {
      damping: 16,
      stiffness: 300,
      mass: 0.6,
    });
  }, [isActive, iconScale]);

  const animIconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value * pressScale.value }],
  }));

  const tintColor = isActive ? item.activeTint || '#111827' : '#52525B';

  return (
    <Pressable
      style={styles.tabTouch}
      onPressIn={() => {
        pressScale.value = withSpring(0.9, { stiffness: 450, damping: 24 });
      }}
      onPressOut={() => {
        pressScale.value = withSpring(1, { stiffness: 320, damping: 18 });
      }}
      onPress={onPress}
    >
      <Animated.View style={[styles.iconWrap, animIconStyle]}>
        <Ionicons
          name={isActive ? item.activeIcon : item.inactiveIcon}
          size={21}
          color={tintColor}
        />
        {!!item.badgeCount && item.badgeCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeTxt}>
              {item.badgeCount > 99 ? '99+' : item.badgeCount}
            </Text>
          </View>
        )}
      </Animated.View>
      <Text style={[styles.tabLabel, isActive && styles.tabLabelActive, isActive && item.activeTint ? { color: item.activeTint } : null]}>
        {item.label}
      </Text>
    </Pressable>
  );
};

export const LiquidGlassTabBar: React.FC<Props> = ({
  activeTab,
  onSelectTab,
  eventsCount,
  incompleteCount,
  dueSubsCount = 0,
}) => {
  const canUseNativeLiquidGlass =
    Platform.OS === 'ios' &&
    isGlassEffectAPIAvailable() &&
    isLiquidGlassAvailable();

  const tabs: TabConfig[] = [
    {
      key: 'today',
      label: '今天',
      activeIcon: 'home',
      inactiveIcon: 'home-outline',
      badgeCount: eventsCount,
    },
    {
      key: 'health',
      label: '体重饮食',
      activeIcon: 'nutrition',
      inactiveIcon: 'nutrition-outline',
    },
    {
      key: 'run',
      label: '运动',
      activeIcon: 'footsteps',
      inactiveIcon: 'footsteps-outline',
      activeTint: '#059669',
    },
    {
      key: 'todos',
      label: '待办',
      activeIcon: 'checkbox',
      inactiveIcon: 'checkbox-outline',
      badgeCount: incompleteCount,
      activeTint: '#4F46E5',
    },
    {
      key: 'subs',
      label: '订阅',
      activeIcon: 'card',
      inactiveIcon: 'card-outline',
      badgeCount: dueSubsCount,
      activeTint: '#0284C7',
    },
  ];

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.key === activeTab)
  );

  const [innerWidth, setInnerWidth] = useState(0);
  const translateX = useSharedValue(0);
  const pillScaleY = useSharedValue(1);

  const tabWidth = innerWidth > 0 ? innerWidth / tabs.length : 0;

  useEffect(() => {
    if (tabWidth > 0) {
      pillScaleY.value = 0.92;
      pillScaleY.value = withSpring(1, { damping: 14, stiffness: 260 });
      translateX.value = withSpring(activeIndex * tabWidth, SPRING_CONFIG);
    }
  }, [activeIndex, tabWidth, translateX, pillScaleY]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setInnerWidth(w);
  };

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { scaleY: pillScaleY.value },
    ],
  }));

  const handleSelect = (key: NavTabKey) => {
    if (key !== activeTab || key === 'run') {
      Haptics.selectionAsync().catch(() => {});
      onSelectTab(key);
    }
  };

  const renderInnerContent = () => (
    <View style={styles.innerTrack} onLayout={handleLayout}>
      {/* Sliding Liquid Glass Active Indicator */}
      {tabWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingPillWrap,
            { width: tabWidth },
            indicatorStyle,
          ]}
        >
          {canUseNativeLiquidGlass ? (
            <GlassView
              glassEffectStyle="clear"
              colorScheme="light"
              style={styles.nativeActiveBubble}
            />
          ) : (
            <LinearGradient
              colors={['rgba(255,255,255,0.95)', 'rgba(244,244,248,0.72)']}
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={styles.fallbackActiveBubble}
            />
          )}
        </Animated.View>
      )}

      {tabs.map((item) => (
        <TabButtonItem
          key={item.key}
          item={item}
          isActive={activeTab === item.key}
          onPress={() => handleSelect(item.key)}
        />
      ))}
    </View>
  );

  return (
    <View style={styles.outerWrap} pointerEvents="box-none">
      {canUseNativeLiquidGlass ? (
        <GlassContainer spacing={12} style={styles.shadowShell}>
          <GlassView
            glassEffectStyle="regular"
            isInteractive
            colorScheme="light"
            style={styles.nativeGlassBar}
          >
            {renderInnerContent()}
          </GlassView>
        </GlassContainer>
      ) : (
        <View style={styles.shadowShell}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 68 : 90}
            tint="systemChromeMaterialLight"
            style={styles.fallbackBlurBar}
          >
            {/* Liquid Glass Specular Rim Highlight */}
            <LinearGradient
              pointerEvents="none"
              colors={[
                'rgba(255,255,255,0.78)',
                'rgba(255,255,255,0.22)',
                'rgba(255,255,255,0.48)',
              ]}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            {renderInnerContent()}
          </BlurView>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrap: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 24 : 16,
    left: 22,
    right: 22,
    alignItems: 'center',
  },
  shadowShell: {
    width: '100%',
    borderRadius: 34,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.13,
    shadowRadius: 22,
    elevation: 8,
  },
  nativeGlassBar: {
    width: '100%',
    borderRadius: 34,
    paddingHorizontal: 6,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  fallbackBlurBar: {
    width: '100%',
    borderRadius: 34,
    paddingHorizontal: 6,
    paddingVertical: 5,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.88)',
    backgroundColor:
      Platform.OS === 'ios' ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.88)',
  },
  innerTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    width: '100%',
  },
  slidingPillWrap: {
    position: 'absolute',
    top: 1,
    bottom: 1,
    left: 0,
    paddingHorizontal: 3,
  },
  nativeActiveBubble: {
    flex: 1,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.52)',
    borderWidth: 0.8,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  fallbackActiveBubble: {
    flex: 1,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
  },
  tabTouch: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 2,
  },
  iconWrap: {
    position: 'relative',
    height: 23,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#52525B',
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    color: '#111827',
    fontWeight: '800',
  },
  badge: {
    position: 'absolute',
    right: -10,
    top: -4,
    backgroundColor: '#EF4444',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: '#FFFFFF',
  },
  badgeTxt: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
});
