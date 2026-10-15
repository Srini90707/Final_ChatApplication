import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemedStyles } from '@/theme';
import { createStyles } from './EmptyChatsState.styles';

export interface EmptyChatsStateProps {
  onStartNewChat: () => void;
}

export const EmptyChatsState: React.FC<EmptyChatsStateProps> = ({ onStartNewChat }) => {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.container}>
      {/* Modern Overlapping Chat-Bubble Illustration */}
      <View style={styles.illustrationWrapper}>
        <View style={styles.outerGlowRing}>
          <View style={styles.innerGlowRing}>
            <View style={styles.iconCenterBadge}>
              <Ionicons name="chatbubbles" size={36} color="#FFFFFF" />
            </View>
          </View>
        </View>

        {/* Small floating accents */}
        <View style={styles.sparkleTopRight}>
          <Ionicons name="sparkles" size={14} color="#FFFFFF" />
        </View>
        <View style={styles.sparkleBottomLeft}>
          <Ionicons name="chatbubble-ellipses" size={12} color="#FFFFFF" />
        </View>
      </View>

      {/* Heading & Subtitle */}
      <Text style={styles.title}>Your conversations start here</Text>
      <Text style={styles.subtitle}>
        Connect with friends and start chatting instantly.
      </Text>

      {/* Primary Blue Button */}
      <TouchableOpacity
        style={styles.actionButton}
        onPress={onStartNewChat}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel="Start New Chat"
      >
        <Ionicons name="add" size={20} color="#FFFFFF" style={styles.actionButtonIcon} />
        <Text style={styles.actionButtonText}>Start New Chat</Text>
      </TouchableOpacity>

      {/* Small Supporting Note */}
      <Text style={styles.supportingNote}>
        Chat with anyone using their mobile number.
      </Text>
    </View>
  );
};
