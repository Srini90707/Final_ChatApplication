import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
// expo-image: decoded photos are cached in memory and on disk (no refetch on revisit).
import { Image } from 'expo-image';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { AtmosphericBackground } from '@/components/common';
import { connectionApi } from '@/services/connection/connectionApi';
import { groupApi } from '@/services/group/groupApi';
import { useTheme, useThemedStyles } from '@/theme';
import { BackendUserDto } from '@/types/auth';
import { createStyles } from './SelectGroupMembersScreen.styles';
import { toImageUri } from '@/utils/imageUri';

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

export interface SelectGroupMembersScreenProps {
  existingGroupId?: string;
  onMembersAdded?: () => void;
}

export const SelectGroupMembersScreen: React.FC<SelectGroupMembersScreenProps> = ({
  existingGroupId,
  onMembersAdded,
}) => {
  const router = useRouter();
  const params = useLocalSearchParams<{ groupId?: string }>();
  const groupId = existingGroupId || params.groupId;
  const isAddingToExisting = Boolean(groupId);

  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [friends, setFriends] = useState<BackendUserDto[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<BackendUserDto[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // 1. Fetch only ACCEPTED friends (or eligible candidates if adding to an existing group)
  const loadEligibleContacts = useCallback(async () => {
    try {
      setLoading(true);
      if (isAddingToExisting && groupId) {
        // Strict gatekeeper: backend returns accepted friends NOT yet in this group
        const candidates = await groupApi.getEligibleCandidates(groupId);
        setFriends(candidates);
      } else {
        // Strict gatekeeper: frontend fetches only accepted friends
        const acceptedFriends = await connectionApi.getFriends();
        setFriends(acceptedFriends);
      }
    } catch (err) {
      console.error('[SelectGroupMembers] Error loading eligible friends:', err);
    } finally {
      setLoading(false);
    }
  }, [isAddingToExisting, groupId]);

  useEffect(() => {
    loadEligibleContacts();
  }, [loadEligibleContacts]);

  // 2. Filter contacts by search query
  const filteredFriends = useMemo(() => {
    if (!searchQuery.trim()) return friends;
    const q = searchQuery.toLowerCase().trim();
    const qDigits = q.replace(/\D/g, '');
    return friends.filter((f) => {
      const name = (f.name || '').toLowerCase();
      const num = (f.number || '').toLowerCase();
      const numDigits = num.replace(/\D/g, '');

      if (name.includes(q)) return true;
      if (num.includes(q)) return true;
      if (qDigits.length > 0) {
        if (numDigits.includes(qDigits) || qDigits.includes(numDigits)) return true;
        if (
          qDigits.length >= 10 &&
          numDigits.length >= 10 &&
          qDigits.slice(-10) === numDigits.slice(-10)
        ) {
          return true;
        }
      }
      return false;
    });
  }, [friends, searchQuery]);

  const toggleSelectFriend = (friend: BackendUserDto) => {
    setSelectedFriends((prev) => {
      const isSelected = prev.some((item) => item.number === friend.number);
      if (isSelected) {
        return prev.filter((item) => item.number !== friend.number);
      } else {
        return [...prev, friend];
      }
    });
  };

  const handleNext = async () => {
    if (selectedFriends.length === 0) return;

    if (isAddingToExisting && groupId) {
      try {
        setSubmitting(true);
        const memberIds = selectedFriends.map((f) => f.number);
        await groupApi.addMembers(groupId, memberIds);
        onMembersAdded?.();
        router.back();
      } catch (err: any) {
        alert(err?.response?.data?.message || 'Failed to add members to group');
      } finally {
        setSubmitting(false);
      }
    } else {
      // Navigate to step 2: Group Details (name, avatar, description)
      router.push({
        pathname: '/(main)/groups/details' as any,
        params: {
          members: JSON.stringify(selectedFriends),
        },
      });
    }
  };

  const selectedCount = selectedFriends.length;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Diffuse Watercolor Ambient Background */}
      <AtmosphericBackground />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.75}
        >
          <Ionicons name="arrow-back" size={20} color="#2A2F4F" />
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>
            {isAddingToExisting ? 'Add Participants' : 'New Group'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {selectedCount === 0
              ? 'Only accepted contacts can be added'
              : `${selectedCount} of ${friends.length} selected`}
          </Text>
        </View>
      </View>

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color={theme.colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search contacts..."
          placeholderTextColor={theme.colors.placeholder}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            style={styles.clearSearch}
            onPress={() => setSearchQuery('')}
          >
            <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Selected Horizontal Tray */}
      {selectedCount > 0 && (
        <View style={styles.selectedTray}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {selectedFriends.map((f) => (
              <TouchableOpacity
                key={f.number}
                style={styles.selectedChip}
                onPress={() => toggleSelectFriend(f)}
                activeOpacity={0.7}
              >
                <View style={styles.selectedAvatarContainer}>
                  {f.profileImage ? (
                    <Image
                      source={{
                        uri: toImageUri(f.profileImage),
                      }}
                      style={styles.selectedAvatarImage}
                    />
                  ) : (
                    <View style={styles.selectedAvatar}>
                      <Text style={styles.selectedAvatarText}>{getInitials(f.name)}</Text>
                    </View>
                  )}
                  <View style={styles.removeChipBadge}>
                    <Ionicons name="close" size={10} color="#FFFFFF" />
                  </View>
                </View>
                <Text style={styles.selectedChipName} numberOfLines={1}>
                  {f.name?.split(' ')[0] || 'Member'}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Main Contact List */}
      {loading ? (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color="#5465F0" />
        </View>
      ) : filteredFriends.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="people-outline" size={38} color="#5465F0" />
          </View>
          <Text style={styles.emptyTitle}>
            {friends.length === 0 ? 'No accepted contacts yet' : 'No contacts found'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {friends.length === 0
              ? 'Only people who have accepted your connection request can be added to groups. Find and connect with people to add them!'
              : `No contact matches "${searchQuery}"`}
          </Text>
          {friends.length === 0 && (
            <TouchableOpacity
              onPress={() => router.push('/(main)/discover' as any)}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={['#5465F0', '#8B6CF0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.emptyActionButton}
              >
                <Ionicons name="person-add" size={16} color="#FFFFFF" />
                <Text style={styles.emptyActionText}>Find Contacts</Text>
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={filteredFriends}
          keyExtractor={(item) => item.number}
          showsVerticalScrollIndicator={false}
          // Render (and load photos for) roughly one screen of contacts; the rest as it scrolls.
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContainer}
          renderItem={({ item }) => {
            const isSelected = selectedFriends.some((f) => f.number === item.number);
            return (
              <TouchableOpacity
                style={[styles.memberItem, isSelected && styles.memberItemSelected]}
                onPress={() => toggleSelectFriend(item)}
                activeOpacity={0.7}
              >
                {item.profileImage ? (
                  <Image
                    source={{
                      uri: toImageUri(item.profileImage),
                    }}
                    style={styles.memberAvatarImage}
                  />
                ) : (
                  <View style={styles.memberAvatar}>
                    <Text style={styles.memberAvatarText}>{getInitials(item.name)}</Text>
                  </View>
                )}
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>{item.name}</Text>
                </View>
                <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                  {isSelected && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Floating Action Button */}
      {selectedCount > 0 && (
        <TouchableOpacity
          style={[styles.fabContainer, submitting && styles.fabDisabled]}
          onPress={handleNext}
          disabled={submitting}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={['#5465F0', '#8B6CF0']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.fabGradient}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.fabText}>
                  {isAddingToExisting ? 'Add' : 'Next'}
                </Text>
                <View style={styles.fabBadge}>
                  <Text style={styles.fabBadgeText}>{selectedCount}</Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" style={{ marginLeft: 6 }} />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
};
