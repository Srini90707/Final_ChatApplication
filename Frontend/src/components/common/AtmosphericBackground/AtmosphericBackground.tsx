import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '@/theme';

export const AtmosphericBackground: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const { theme } = useTheme();

  const isDark = theme.isDark;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          {/* Top-Left Sky Wave Gradient */}
          <LinearGradient id="topLeftWave" x1="0%" y1="0%" x2="80%" y2="80%">
            <Stop
              offset="0%"
              stopColor={isDark ? '#1E3A8A' : '#BFDBFE'}
              stopOpacity={isDark ? 0.35 : 0.75}
            />
            <Stop
              offset="60%"
              stopColor={isDark ? '#172554' : '#DBEAFE'}
              stopOpacity={isDark ? 0.2 : 0.45}
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#0B1120' : '#FFFFFF'}
              stopOpacity={0}
            />
          </LinearGradient>

          {/* Top-Right Lavender / Sky Wave Gradient */}
          <LinearGradient id="topRightWave" x1="100%" y1="0%" x2="20%" y2="80%">
            <Stop
              offset="0%"
              stopColor={isDark ? '#2E1065' : '#C7D2FE'}
              stopOpacity={isDark ? 0.35 : 0.7}
            />
            <Stop
              offset="50%"
              stopColor={isDark ? '#1E293B' : '#DBEAFE'}
              stopOpacity={isDark ? 0.2 : 0.45}
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#0B1120' : '#FFFFFF'}
              stopOpacity={0}
            />
          </LinearGradient>

          {/* Middle-Right Fluid Cloud Wave Gradient */}
          <LinearGradient id="midRightWave" x1="100%" y1="30%" x2="30%" y2="60%">
            <Stop
              offset="0%"
              stopColor={isDark ? '#1E3A8A' : '#C7E2FE'}
              stopOpacity={isDark ? 0.3 : 0.65}
            />
            <Stop
              offset="60%"
              stopColor={isDark ? '#172554' : '#E0F2FE'}
              stopOpacity={isDark ? 0.15 : 0.35}
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#0B1120' : '#FFFFFF'}
              stopOpacity={0}
            />
          </LinearGradient>

          {/* Bottom-Right Curved Fluid Wave Gradient */}
          <LinearGradient id="bottomRightWave" x1="100%" y1="100%" x2="40%" y2="50%">
            <Stop
              offset="0%"
              stopColor={isDark ? '#2E1065' : '#C7D2FE'}
              stopOpacity={isDark ? 0.3 : 0.65}
            />
            <Stop
              offset="55%"
              stopColor={isDark ? '#1E293B' : '#DBEAFE'}
              stopOpacity={isDark ? 0.15 : 0.35}
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#0B1120' : '#FFFFFF'}
              stopOpacity={0}
            />
          </LinearGradient>
        </Defs>

        {/* Top-Left Organic Wave */}
        <Path
          d={`M 0,0 L ${width * 0.55},0 C ${width * 0.42},${height * 0.11} ${width * 0.15},${height * 0.15} 0,${height * 0.2} Z`}
          fill="url(#topLeftWave)"
        />

        {/* Top-Right Organic Wave */}
        <Path
          d={`M ${width * 0.42},0 C ${width * 0.6},${height * 0.08} ${width * 0.72},${height * 0.05} ${width},${height * 0.15} L ${width},0 Z`}
          fill="url(#topRightWave)"
        />

        {/* Middle-Right Fluid Cloud */}
        <Path
          d={`M ${width},${height * 0.22} C ${width * 0.65},${height * 0.3} ${width * 0.7},${height * 0.48} ${width},${height * 0.56} Z`}
          fill="url(#midRightWave)"
        />

        {/* Bottom-Right Fluid Wave */}
        <Path
          d={`M ${width},${height * 0.76} C ${width * 0.72},${height * 0.84} ${width * 0.78},${height * 0.94} ${width * 0.86},${height} L ${width},${height} Z`}
          fill="url(#bottomRightWave)"
        />
      </Svg>
    </View>
  );
};
