import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  useReducedMotion,
  withSpring,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  scaleDown?: number;
  children: React.ReactNode;
}

export const SpringPressable: React.FC<Props> = ({
  style,
  scaleDown = 0.968,
  onPressIn,
  onPressOut,
  children,
  ...rest
}) => {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      hitSlop={8}
      {...rest}
      style={[style, animatedStyle]}
      onPressIn={(e) => {
        scale.set(withSpring(reducedMotion ? 1 : Math.max(.96,scaleDown), {
          stiffness: 450,
          damping: 26,
          mass: 0.6,
        }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, {
          stiffness: 320,
          damping: 20,
          mass: 0.7,
        }));
        onPressOut?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
};
