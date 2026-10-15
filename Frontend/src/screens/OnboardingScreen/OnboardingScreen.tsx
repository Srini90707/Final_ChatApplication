import React, { useRef, useState } from 'react';
import {
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StatusBar,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { storageService } from '@/services/storage/storageService';
import { useThemedStyles } from '@/theme';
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
    subtitle: 'Message your friends, share moments, and stay close — always.',
  },
  {
    id: '3',
    image: require('../../../assets/images/onboarding-3.jpg'),
    title: 'More Than Just Messages',
    subtitle: 'Share photos, videos, voice notes, files and more.',
  },
];

export const OnboardingScreen: React.FC = () => {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { width, height } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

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

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrollOffset = event.nativeEvent.contentOffset.x;
    const index = Math.round(scrollOffset / width);
    if (index >= 0 && index < SLIDES.length && index !== activeIndex) {
      setActiveIndex(index);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {/* Top Overlay: Skip Button */}
      <SafeAreaView edges={['top']} style={styles.headerOverlay} pointerEvents="box-none">
        {activeIndex < SLIDES.length - 1 && (
          <TouchableOpacity
            style={styles.skipBtn}
            onPress={handleFinish}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Skip onboarding"
          >
            <Text style={styles.skipBtnText}>Skip</Text>
          </TouchableOpacity>
        )}
      </SafeAreaView>

      {/* Full-Screen Slides Pager */}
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
          <View style={[styles.slideItem, { width, height }]}>
            <Image
              source={item.image}
              style={styles.image}
              resizeMode="cover"
              accessibilityLabel={`${item.title} - ${item.subtitle}`}
            />
          </View>
        )}
      />

      {/* Bottom Interactive Navigation */}
      <SafeAreaView edges={['bottom']} style={styles.footerOverlay} pointerEvents="box-none">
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

        {/* Action Button */}
        {activeIndex < SLIDES.length - 1 ? (
          <TouchableOpacity
            style={styles.nextBtn}
            onPress={handleNext}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Next slide"
          >
            <Ionicons name="arrow-forward" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.startBtn}
            onPress={handleFinish}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Let's start"
          >
            <Text style={styles.startBtnText}>{"Let's Start"}</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </SafeAreaView>
    </View>
  );
};
