import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '@/theme';

/**
 * The app's backdrop: a soft top-to-bottom grading (periwinkle mist into lavender into the base
 * surface) with one gentle glow at the top. Deliberately quiet so content and the periwinkle
 * actions carry the colour. Render it as the first child of a screen's root view.
 */
export const AtmosphericBackground: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const { theme } = useTheme();
  const isDark = theme.isDark;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={theme.colors.backgroundGradient}
        locations={[0, 0.45, 1]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg width={width} height={height * 0.45} style={styles.glow}>
        <Defs>
          <RadialGradient id="topGlow" cx="70%" cy="0%" rx="75%" ry="70%">
            <Stop offset="0%" stopColor={isDark ? '#5465F0' : '#C9CFFF'} stopOpacity={isDark ? 0.22 : 0.55} />
            <Stop offset="55%" stopColor={isDark ? '#7A62E8' : '#E4DBFF'} stopOpacity={isDark ? 0.08 : 0.3} />
            <Stop offset="100%" stopColor={theme.colors.background} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={width * 0.7} cy={0} rx={width * 0.95} ry={height * 0.42} fill="url(#topGlow)" />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  glow: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
