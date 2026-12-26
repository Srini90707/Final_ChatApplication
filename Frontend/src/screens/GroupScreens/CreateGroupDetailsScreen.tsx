import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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
import { groupApi } from '@/services/group/groupApi';
import { useTheme, useThemedStyles } from '@/theme';
import { BackendUserDto } from '@/types/auth';
import { createStyles } from './CreateGroupDetailsScreen.styles';
import { toImageUri } from '@/utils/imageUri';

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

export const CreateGroupDetailsScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ members: string }>();
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();

  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const selectedMembers: BackendUserDto[] = React.useMemo(() => {
    try {
      return params.members ? JSON.parse(params.members) : [];
    } catch {
      return [];
    }
  }, [params.members]);

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      Alert.alert('Group Name Required', 'Please enter a name for your group.');
      return;
    }

    if (selectedMembers.length === 0) {
      Alert.alert('Members Required', 'At least one contact must be selected.');
      return;
    }

    try {
      setCreating(true);
      const memberIds = selectedMembers.map((m) => m.number);

      const createdGroup = await groupApi.createGroup({
        name: groupName.trim(),
        description: description.trim() || undefined,
        memberIds,
      });

      // Navigate straight to group chat room
      router.replace({
        pathname: '/(main)/groups/[groupId]' as any,
        params: { groupId: createdGroup.id },
      });
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to create group';
      Alert.alert('Error', msg);
    } finally {
      setCreating(false);
    }
  };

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
        <Text style={styles.headerTitle}>New Group Details</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Main Details Card */}
          <View style={styles.formCard}>
            {/* Avatar Header */}
            <View style={styles.avatarSection}>
              <View style={styles.avatarWrapper}>
                <Ionicons name="people" size={44} color="#5465F0" />
                <View style={styles.avatarCameraBadge}>
                  <Ionicons name="camera" size={16} color="#FFFFFF" />
                </View>
              </View>
              <Text style={styles.avatarHint}>Group Profile Picture</Text>
            </View>

            {/* Group Name Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Group Subject</Text>
              <View style={styles.nameInputRow}>
                <TextInput
                  style={styles.nameInput}
                  placeholder="Type group subject here..."
                  placeholderTextColor={theme.colors.placeholder}
                  value={groupName}
                  onChangeText={setGroupName}
                  maxLength={100}
                  autoFocus
                />
                <Text style={styles.charCount}>{100 - groupName.length}</Text>
              </View>
            </View>

            {/* Group Description Input */}
            <View style={[styles.inputGroup, { marginBottom: 0 }]}>
              <Text style={styles.inputLabel}>Description (Optional)</Text>
              <TextInput
                style={styles.descInput}
                placeholder="What is this group about?"
                placeholderTextColor={theme.colors.placeholder}
                value={description}
                onChangeText={setDescription}
                maxLength={255}
                multiline
              />
            </View>
          </View>

          {/* Participants Preview Roster Card */}
          <View style={styles.rosterCard}>
            <View style={styles.rosterTitleRow}>
              <Text style={styles.rosterTitle}>Participants</Text>
              <View style={styles.rosterCountBadge}>
                <Text style={styles.rosterCountText}>
                  {selectedMembers.length + 1} members
                </Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {selectedMembers.map((member) => (
                <View key={member.number} style={styles.rosterChip}>
                  {member.profileImage ? (
                    <Image
                      source={{
                        uri: toImageUri(member.profileImage),
                      }}
                      style={styles.rosterAvatarImage}
                    />
                  ) : (
                    <View style={styles.rosterAvatar}>
                      <Text style={styles.rosterAvatarText}>{getInitials(member.name)}</Text>
                    </View>
                  )}
                  <Text style={styles.rosterName} numberOfLines={1}>
                    {member.name?.split(' ')[0] || 'Member'}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>

          {/* Create Button */}
          <TouchableOpacity
            style={[
              styles.createButtonContainer,
              (!groupName.trim() || creating) && styles.createButtonDisabled,
            ]}
            onPress={handleCreateGroup}
            disabled={!groupName.trim() || creating}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={['#5465F0', '#8B6CF0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.createButtonGradient}
            >
              {creating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.createButtonText}>Create Group</Text>
                  <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};
