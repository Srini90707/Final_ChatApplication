import React, { useRef, useState } from 'react';
import {
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { AtmosphericBackground } from '@/components/common';
import { storageService } from '@/services/storage/storageService';
import { useTheme, useThemedStyles } from '@/theme';
import { createStyles } from './OnboardingScreen.styles';

const SLIDES = [
  {
    id: '1',
    image: require('../../../assets/images/onboarding-1.jpg'),
    title: 'S Chat',
    subtitle: 'Connect. Chat. Belong.',
  },
  {
    id: '2',
    image: require('../../../assets/images/onboarding-2.jpg'),
    title: 'Your World, In Chats',
    subtitle: 'Message friends, share moments, and stay close — always.',
  },
  {
    id: '3',
    image: require('../../../assets/images/onboarding-3.jpg'),
    title: 'More Than Just Messages',
    subtitle: 'Share photos, voice notes, files, and high-quality calls.',
  },
];

export const OnboardingScreen: React.FC = () => {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { width, height } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  // Scaled down hero image dimensions
  const cardWidth = Math.min(width * 0.78, 310);
  const cardHeight = Math.min(height * 0.46, 370);

  const handleFinish = async () => {
    try {
      await storageService.setOnboardingCompleted(true);
    } catch {
      // Ignore storage errors and proceed
    }
    router.replace('/(auth)/register');
  };

  const handleNext = () => {
    if (activeIndex < SLIDES.length - 1) {
      flatListRef.current?.scrollToIndex({
        index: activeIndex + 1,
        animated: true,
      });
    } else {
      handleFinish();
    }
  };

  const handleBack = () => {
    if (activeIndex > 0) {
      flatListRef.current?.scrollToIndex({
        index: activeIndex - 1,
        animated: true,
      });
    }
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrollOffset = event.nativeEvent.contentOffset.x;
    const index = Math.round(scrollOffset / width);
    if (index >= 0 && index < SLIDES.length && index !== activeIndex) {
      setActiveIndex(index);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      {/* Diffuse Watercolor Ambient Background */}
      <AtmosphericBackground />

      {/* Top Header: Brand Badge & Skip Button */}
      <View style={styles.header}>
        <View style={styles.brandBadge}>
          <Ionicons name="chatbubbles" size={15} color={theme.colors.primary} />
          <Text style={styles.brandBadgeText}>S Chat</Text>
        </View>

        {activeIndex < SLIDES.length - 1 ? (
          <TouchableOpacity
            style={styles.skipBtn}
            onPress={handleFinish}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Skip onboarding"
          >
            <Text style={styles.skipBtnText}>Skip</Text>
            <Ionicons
              name="chevron-forward"
              size={14}
              color={theme.colors.textSecondary}
            />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {/* Central Hero Slider */}
      <View style={styles.pagerContainer}>
        <FlatList
          ref={flatListRef}
          data={SLIDES}
          keyExtractor={(item) => item.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          bounces={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          renderItem={({ item }) => (
            <View style={[styles.slideItem, { width }]}>
              {/* Scaled-down Hero Card with Ambient Glow */}
              <View style={styles.heroContainer}>
                <View style={styles.ambientGlow} />
                <View
                  style={[
                    styles.heroCard,
                    { width: cardWidth, height: cardHeight },
                  ]}
                >
                  <Image
                    source={item.image}
                    style={styles.image}
                    resizeMode="cover"
                    accessibilityLabel={`${item.title} - ${item.subtitle}`}
                  />
                </View>
              </View>

              {/* Slide Typography Block */}
              <View style={styles.textContainer}>
                <Text style={styles.slideTitle}>{item.title}</Text>
                <Text style={styles.slideSubtitle}>{item.subtitle}</Text>
              </View>
            </View>
          )}
        />
      </View>

      {/* Bottom Interactive Navigation */}
      <View style={styles.footer}>
        {/* Animated Dots */}
        <View style={styles.paginationDots}>
          {SLIDES.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                activeIndex === index ? styles.dotActive : styles.dotInactive,
              ]}
            />
          ))}
        </View>

        {/* Action Buttons: Back + Next/Get Started */}
        <View style={styles.actionButtonsRow}>
          {activeIndex > 0 && (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={handleBack}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Previous slide"
            >
              <Ionicons
                name="arrow-back"
                size={18}
                color={theme.colors.textPrimary}
              />
            </TouchableOpacity>
          )}

          {activeIndex < SLIDES.length - 1 ? (
            <TouchableOpacity
              style={styles.nextBtnContainer}
              onPress={handleNext}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Next slide"
            >
              <LinearGradient
                colors={['#5465F0', '#8B6CF0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.nextBtnGradient}
              >
                <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.startBtnContainer}
              onPress={handleFinish}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Get started"
            >
              <LinearGradient
                colors={['#5465F0', '#8B6CF0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.startBtnGradient}
              >
                <Text style={styles.startBtnText}>{"Get Started"}</Text>
                <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
};
