import React, { useState } from 'react';
import {
  Alert,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheet, BottomSheetOption } from '@/components/common';
import { useTheme, useThemedStyles } from '@/theme';
import { Message } from '@/types/chat';
import { isValidMessage, sanitizeMessageText } from '@/utils/messageUtils';
import { createStyles } from './MessageInput.styles';

export interface SendMediaParams {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
  messageType: 'image' | 'pdf' | 'document';
  caption?: string;
}

export interface MessageInputProps {
  onSendMessage: (text: string) => void;
  onSendMediaMessage?: (params: SendMediaParams) => void;
  editingMessage?: Message | null;
  onUpdateMessage?: (messageId: string, newText: string) => void;
  onCancelEdit?: () => void;
  disabled?: boolean;
  placeholder?: string;
}

export const MessageInput: React.FC<MessageInputProps> = ({
  onSendMessage,
  onSendMediaMessage,
  editingMessage,
  onUpdateMessage,
  onCancelEdit,
  disabled = false,
  placeholder = 'Type a message...',
}) => {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [text, setText] = useState('');
  const [showAttachSheet, setShowAttachSheet] = useState(false);

  React.useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.text || '');
    } else {
      setText('');
    }
  }, [editingMessage]);

  const canSend = isValidMessage(text) && !disabled;

  const handleSend = () => {
    if (!canSend) return;
    const cleanText = sanitizeMessageText(text);

    if (editingMessage && onUpdateMessage) {
      onUpdateMessage(editingMessage.id, cleanText);
    } else {
      onSendMessage(cleanText);
    }
    setText('');
  };

  const handleAttachment = () => {
    if (disabled) return;
    setShowAttachSheet(true);
  };

  const handlePickImage = async () => {
    setShowAttachSheet(false);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsEditing: false,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const fileName = asset.fileName || `image_${Date.now()}.jpg`;
        onSendMediaMessage?.({
          uri: asset.uri,
          name: fileName,
          mimeType: asset.mimeType || 'image/jpeg',
          size: asset.fileSize,
          messageType: 'image',
          caption: text.trim() || undefined,
        });
        setText('');
      }
    } catch {
      Alert.alert('Error', 'Unable to select photo.');
    }
  };

  const handleTakePhoto = async () => {
    setShowAttachSheet(false);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Camera permission is needed to take photos.');
        return;
      }

      const res = await ImagePicker.launchCameraAsync({
        quality: 0.7,
        allowsEditing: false,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const fileName = asset.fileName || `photo_${Date.now()}.jpg`;
        onSendMediaMessage?.({
          uri: asset.uri,
          name: fileName,
          mimeType: asset.mimeType || 'image/jpeg',
          size: asset.fileSize,
          messageType: 'image',
          caption: text.trim() || undefined,
        });
        setText('');
      }
    } catch {
      Alert.alert('Error', 'Unable to capture photo.');
    }
  };

  const handlePickDocument = async () => {
    setShowAttachSheet(false);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', '*/*'],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const fileName = asset.name || `file_${Date.now()}`;
        const mime = asset.mimeType || 'application/octet-stream';
        const isPdf = mime.includes('pdf') || fileName.toLowerCase().endsWith('.pdf');

        onSendMediaMessage?.({
          uri: asset.uri,
          name: fileName,
          mimeType: mime,
          size: asset.size,
          messageType: isPdf ? 'pdf' : 'document',
          caption: text.trim() || undefined,
        });
        setText('');
      }
    } catch {
      Alert.alert('Error', 'Unable to select document.');
    }
  };

  const handleShareLocation = async () => {
    setShowAttachSheet(false);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Location access is needed to share your current location.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const mapsUrl = `https://maps.google.com/?q=${loc.coords.latitude},${loc.coords.longitude}`;
      onSendMessage(`My Location: ${mapsUrl}`);
    } catch {
      Alert.alert('Location Error', 'Unable to retrieve current location.');
    }
  };

  const handleEmoji = () => {
    setText((prev) => prev + ' 😊');
  };

  const handleMicPress = () => {
    Alert.alert('Voice Note', 'Hold to record voice notes coming soon.');
  };

  const attachOptions: BottomSheetOption[] = [
    {
      label: 'Camera',
      icon: 'camera-outline',
      color: '#EC4899',
      onPress: handleTakePhoto,
    },
    {
      label: 'Photo & Video Library',
      icon: 'images-outline',
      color: '#8B5CF6',
      onPress: handlePickImage,
    },
    {
      label: 'Document / PDF',
      icon: 'document-text-outline',
      color: '#3B82F6',
      onPress: handlePickDocument,
    },
    {
      label: 'Current Location',
      icon: 'location-outline',
      color: '#10B981',
      onPress: handleShareLocation,
    },
  ];

  return (
    <>
      <View style={styles.container}>
        {/* Editing banner */}
        {editingMessage && (
          <View style={styles.editingBanner}>
            <View style={styles.editingContent}>
              <Ionicons
                name="pencil"
                size={16}
                color={theme.colors.primary}
                style={{ marginRight: 8 }}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.editingTitle}>Editing Message</Text>
                <Text numberOfLines={1} style={styles.editingSnippet}>
                  {editingMessage.text}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onCancelEdit}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close-circle" size={20} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>
        )}

        {/* Input Bar Row */}
        <View style={styles.row}>
          {/* Attachment circular button */}
          <TouchableOpacity
            style={styles.attachButton}
            onPress={handleAttachment}
            activeOpacity={0.7}
            accessibilityLabel="Add attachment"
            accessibilityRole="button"
          >
            <Ionicons name="add" size={24} color={theme.colors.primary} />
          </TouchableOpacity>

          {/* Capsule Text Input */}
          <View style={styles.inputCapsule}>
            <TextInput
              style={styles.textInput}
              value={text}
              onChangeText={setText}
              placeholder={editingMessage ? 'Edit message...' : placeholder}
              placeholderTextColor={theme.colors.placeholder}
              multiline
              maxLength={1500}
              textAlignVertical="center"
            />

            <TouchableOpacity
              style={styles.emojiButton}
              onPress={handleEmoji}
              activeOpacity={0.7}
              accessibilityLabel="Add emoji"
              accessibilityRole="button"
            >
              <Ionicons name="happy-outline" size={22} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Send / Mic Action Button */}
          <TouchableOpacity
            style={[
              styles.sendButton,
              canSend && styles.sendButtonActive,
            ]}
            onPress={canSend ? handleSend : handleMicPress}
            activeOpacity={0.8}
            accessibilityLabel={editingMessage ? 'Save message' : canSend ? 'Send message' : 'Voice note'}
            accessibilityRole="button"
          >
            {canSend ? (
              <LinearGradient
                colors={theme.colors.primaryGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.sendGradient}
              >
                <Ionicons
                  name={editingMessage ? 'checkmark' : 'arrow-up'}
                  size={20}
                  color="#FFFFFF"
                />
              </LinearGradient>
            ) : (
              <Ionicons name="mic-outline" size={21} color={theme.colors.textSecondary} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Attachment Options Bottom Sheet */}
      <BottomSheet
        visible={showAttachSheet}
        onClose={() => setShowAttachSheet(false)}
        title="Share Content"
        options={attachOptions}
      />
    </>
  );
};
