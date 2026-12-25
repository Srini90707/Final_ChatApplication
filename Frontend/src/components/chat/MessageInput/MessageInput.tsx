import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  RecordingOptions,
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BottomSheet } from '@/components/common';
import { AttachmentGrid, AttachmentOption } from './AttachmentGrid';
import { formatDuration } from '@/services/media/mediaService';
import { useTheme, useThemedStyles } from '@/theme';
import { Message, MessageType } from '@/types/chat';
import { isValidMessage, sanitizeMessageText } from '@/utils/messageUtils';
import { createStyles } from './MessageInput.styles';
import { haptics } from '@/utils/haptics';
import type { ReplyRef } from '@/services/media/mediaEnvelope';
import { describeReply } from '@/utils/replyUtils';

/**
 * Voice-note recording: mono AAC at 48 kbps. HIGH_QUALITY is stereo 128 kbps (music quality),
 * which made every voice note ~2.7x larger to upload and download with no audible gain for speech.
 */
const VOICE_NOTE_RECORDING: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 48000,
};

/**
 * iOS re-encodes picked/recorded videos at this quality before handing them over. The default
 * (High) keeps full camera resolution, i.e. tens of MB per minute to upload. (Android ignores it.)
 */
const VIDEO_PICKER_QUALITY = ImagePicker.UIImagePickerControllerQualityType.Medium;
/** Slightly longer than the attachment sheet's close animation. */
const SHEET_CLOSE_DELAY_MS = 300;
const LOCATION_TIMEOUT_MS = 10000;

/** Asks only while the permission is undecided; an existing grant shows nothing. */
async function ensureCameraPermission(): Promise<boolean> {
  let perm = await ImagePicker.getCameraPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await ImagePicker.requestCameraPermissionsAsync();
  return perm.granted;
}

/** Once refused for good, Android no longer shows its prompt: offer the app settings instead. */
function showPermissionSettingsAlert(message: string): void {
  Alert.alert('Permission Required', `${message} You can allow it in Settings.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
  ]);
}
const LAST_KNOWN_MAX_AGE_MS = 5 * 60 * 1000;

export interface SendMediaParams {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
  messageType: MessageType;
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
  /** Called with the input text whenever it changes (drives the typing indicator). */
  onTextChange?: (text: string) => void;
  /** The message being replied to, with the name shown on it ("You" or the contact). */
  replyingTo?: { ref: ReplyRef; name: string } | null;
  onCancelReply?: () => void;
}

export const MessageInput: React.FC<MessageInputProps> = ({
  onSendMessage,
  onSendMediaMessage,
  editingMessage,
  onUpdateMessage,
  onCancelEdit,
  disabled = false,
  placeholder = 'Type a message...',
  onTextChange,
  replyingTo,
  onCancelReply,
}) => {
  const { theme } = useTheme();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  // Starting a reply opens the keyboard, ready to type it.
  const replyId = replyingTo?.ref.id;
  useEffect(() => {
    if (replyId) inputRef.current?.focus();
  }, [replyId]);
  const styles = useThemedStyles(createStyles);
  const [text, setText] = useState('');
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  // Every change, including the input being cleared after a send, reaches the typing indicator.
  useEffect(() => {
    onTextChange?.(text);
  }, [text, onTextChange]);

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorder = useAudioRecorder(VOICE_NOTE_RECORDING);

  useEffect(() => {
    let timer: any = null;
    if (isRecording) {
      timer = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } else {
      setRecordSeconds(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isRecording]);

  useEffect(() => {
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

    haptics.light();
    if (editingMessage && onUpdateMessage) {
      onUpdateMessage(editingMessage.id, cleanText);
    } else {
      onSendMessage(cleanText);
    }
    setText('');
  };

  // The sheet is a Modal: opening the camera/gallery/file picker while it is still animating out
  // can fail (iOS refuses to present over a dismissing modal) or flash it back on return.
  const closeAttachSheet = () =>
    new Promise<void>((resolve) => {
      setShowAttachSheet(false);
      setTimeout(resolve, SHEET_CLOSE_DELAY_MS);
    });

  const handleAttachment = () => {
    if (disabled || isRecording) return;
    setShowAttachSheet(true);
  };

  // 1. Pick Photos or Videos from Library
  const handlePickMedia = async () => {
    await closeAttachSheet();
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.8,
        videoQuality: VIDEO_PICKER_QUALITY,
        allowsEditing: false,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const isVideo =
          asset.type === 'video' ||
          asset.mimeType?.startsWith('video/') ||
          /\.(mp4|mov|mkv|webm|3gp|m4v|avi)$/i.test(asset.fileName || asset.uri);

        const fileName = asset.fileName || (isVideo ? `video_${Date.now()}.mp4` : `image_${Date.now()}.jpg`);
        const mimeType = asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg');

        onSendMediaMessage?.({
          uri: asset.uri,
          name: fileName,
          mimeType,
          size: asset.fileSize,
          messageType: isVideo ? 'video' : 'image',
          caption: text.trim() || undefined,
        });
        setText('');
      }
    } catch {
      Alert.alert('Error', 'Unable to select media from gallery.');
    }
  };

  // 2. Capture Photo with Camera
  const handleTakePhoto = async () => {
    await closeAttachSheet();
    try {
      if (!(await ensureCameraPermission())) {
        showPermissionSettingsAlert('Camera permission is needed to take photos.');
        return;
      }

      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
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

  // 3. Record Video with Camera
  const handleRecordVideo = async () => {
    await closeAttachSheet();
    try {
      if (!(await ensureCameraPermission())) {
        showPermissionSettingsAlert('Camera permission is needed to record videos.');
        return;
      }

      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['videos'],
        // No limit: with one, camera apps show a countdown of the time left (starting at 1:00)
        // instead of the recording time. Long videos are compressed, and anything still over
        // the upload limit is refused with a clear message.
        videoMaxDuration: 0,
        videoQuality: VIDEO_PICKER_QUALITY,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const fileName = asset.fileName || `video_${Date.now()}.mp4`;
        onSendMediaMessage?.({
          uri: asset.uri,
          name: fileName,
          mimeType: asset.mimeType || 'video/mp4',
          size: asset.fileSize,
          messageType: 'video',
          caption: text.trim() || undefined,
        });
        setText('');
      }
    } catch {
      Alert.alert('Error', 'Unable to record video.');
    }
  };

  // 4. Pick Audio file
  const handlePickAudio = async () => {
    await closeAttachSheet();
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['audio/*'],
        copyToCacheDirectory: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        const fileName = asset.name || `audio_${Date.now()}.m4a`;
        const mime = asset.mimeType || 'audio/m4a';

        onSendMediaMessage?.({
          uri: asset.uri,
          name: fileName,
          mimeType: mime,
          size: asset.size,
          messageType: 'audio',
          caption: text.trim() || undefined,
        });
        setText('');
      }
    } catch {
      Alert.alert('Error', 'Unable to select audio file.');
    }
  };

  // 5. Pick Documents / PDFs
  const handlePickDocument = async () => {
    await closeAttachSheet();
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

  // 6. Share Location
  const handleShareLocation = async () => {
    await closeAttachSheet();
    try {
      let locPerm = await Location.getForegroundPermissionsAsync();
      if (!locPerm.granted && locPerm.canAskAgain) locPerm = await Location.requestForegroundPermissionsAsync();
      if (!locPerm.granted) {
        showPermissionSettingsAlert('Location access is needed to share your current location.');
        return;
      }
      if (!(await Location.hasServicesEnabledAsync())) {
        Alert.alert('Location is off', 'Turn on location (GPS) in your phone settings to share where you are.');
        return;
      }
      // A fresh fix can take a long time indoors: wait a limited time, then fall back to the last
      // known position (if recent) instead of appearing to do nothing.
      const loc =
        (await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), LOCATION_TIMEOUT_MS)),
        ])) ?? (await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS }));
      if (!loc) {
        Alert.alert('Location Error', 'Could not get your location. Please try again in a moment.');
        return;
      }
      const mapsUrl = `https://maps.google.com/?q=${loc.coords.latitude},${loc.coords.longitude}`;
      onSendMessage(`My Location: ${mapsUrl}`);
    } catch {
      Alert.alert('Location Error', 'Unable to retrieve current location.');
    }
  };

const QUICK_EMOJIS = [
  '😀', '😂', '🥰', '😍', '🤩', '😎', '🥳', '😭',
  '😡', '🤔', '👍', '👎', '❤️', '🔥', '🎉', '🙏',
  '👏', '💯', '✨', '🤝', '😴', '🤗', '😇', '😜',
];

const QUICK_STICKERS = [
  '👋', '🎉', '❤️', '🔥', '😂', '🥳', '🙏', '💯',
  '🚀', '⭐', '💎', '🏆',
];

  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pickerTab, setPickerTab] = useState<'emoji' | 'sticker'>('emoji');

  const handleEmoji = () => {
    setShowEmojiPicker((prev) => !prev);
  };

  // 7. Voice Note Recording Handlers
  const handleStartRecording = async () => {
    if (disabled) return;
    try {
      // Checked first: when already granted nothing is shown; the system prompt appears only
      // while it is still undecided.
      let perm = await getRecordingPermissionsAsync();
      if (!perm.granted && perm.canAskAgain) perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        showPermissionSettingsAlert('Microphone permission is needed to record voice notes.');
        return;
      }
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordSeconds(0);
      setIsRecording(true);
    } catch (err) {
      console.warn('Failed to start audio recording:', err);
      Alert.alert('Recording Error', 'Unable to start audio recording.');
    }
  };

  const handleCancelRecording = async () => {
    try {
      await recorder.stop();
    } catch {}
    setIsRecording(false);
    setRecordSeconds(0);
  };

  const handleSendVoiceNote = async () => {
    try {
      await recorder.stop();
      setIsRecording(false);

      if (recordSeconds < 1) {
        Alert.alert('Voice Note', 'Hold or record for at least 1 second to send a voice note.');
        setRecordSeconds(0);
        return;
      }

      if (recorder.uri) {
        onSendMediaMessage?.({
          uri: recorder.uri,
          name: `voice_note_${Date.now()}.m4a`,
          mimeType: 'audio/m4a',
          messageType: 'audio',
        });
      }
    } catch (err) {
      console.warn('Failed to stop/send voice note:', err);
      Alert.alert('Recording Error', 'Failed to send voice note.');
    } finally {
      setRecordSeconds(0);
    }
  };

  const attachOptions: AttachmentOption[] = [
    { key: 'gallery', label: 'Gallery', icon: 'images', colors: ['#A78BFA', '#7C3AED'], onPress: handlePickMedia },
    { key: 'camera', label: 'Camera', icon: 'camera', colors: ['#F472B6', '#DB2777'], onPress: handleTakePhoto },
    { key: 'video', label: 'Video', icon: 'videocam', colors: ['#FB7185', '#E11D48'], onPress: handleRecordVideo },
    { key: 'audio', label: 'Audio', icon: 'musical-notes', colors: ['#FBBF24', '#F59E0B'], onPress: handlePickAudio },
    { key: 'document', label: 'Document', icon: 'document-text', colors: ['#818CF8', '#4F46E5'], onPress: handlePickDocument },
    { key: 'location', label: 'Location', icon: 'location', colors: ['#2DD4BF', '#0D9488'], onPress: handleShareLocation },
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

        {/* Replying banner */}
        {replyingTo && !editingMessage && (
          <View style={styles.editingBanner}>
            <View style={styles.editingContent}>
              <Ionicons
                name="arrow-undo"
                size={16}
                color={theme.colors.primary}
                style={{ marginRight: 8 }}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.editingTitle} numberOfLines={1}>
                  Replying to {replyingTo.name}
                </Text>
                <Text numberOfLines={1} style={styles.editingSnippet}>
                  {describeReply(replyingTo.ref).text}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onCancelReply}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Cancel reply"
            >
              <Ionicons name="close-circle" size={20} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>
        )}

        {/* Input Bar Row */}
        <View style={styles.row}>
          {!isRecording && (
            <TouchableOpacity
              style={styles.attachButton}
              onPress={handleAttachment}
              activeOpacity={0.7}
              accessibilityLabel="Add attachment"
              accessibilityRole="button"
            >
              <Ionicons name="add" size={24} color={theme.colors.primary} />
            </TouchableOpacity>
          )}

          {/* If Recording Voice Note */}
          {isRecording ? (
            <View style={styles.recordingCapsule}>
              <View style={styles.recordingLeft}>
                <View style={styles.recordingDot} />
                <Text style={styles.recordingTimer}>{formatDuration(recordSeconds)}</Text>
              </View>
              <TouchableOpacity
                style={styles.recordingCancelBtn}
                onPress={handleCancelRecording}
                activeOpacity={0.7}
              >
                <Ionicons name="trash-outline" size={18} color={theme.colors.textMuted} />
                <Text style={styles.recordingCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* Standard Capsule Text Input */
            <View style={styles.inputCapsule}>
              <TextInput
                ref={inputRef}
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
          )}

          {/* Send / Mic Action Button */}
          <TouchableOpacity
            style={[
              styles.sendButton,
              (canSend || isRecording) && styles.sendButtonActive,
            ]}
            onPress={
              isRecording
                ? handleSendVoiceNote
                : canSend
                ? handleSend
                : handleStartRecording
            }
            activeOpacity={0.8}
            accessibilityLabel={
              isRecording
                ? 'Send voice note'
                : canSend
                ? 'Send message'
                : 'Record voice note'
            }
            accessibilityRole="button"
          >
            {isRecording ? (
              <LinearGradient
                colors={['#EF4444', '#DC2626']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.sendGradient}
              >
                <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
              </LinearGradient>
            ) : canSend ? (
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
              <Ionicons name="mic-outline" size={21} color={theme.colors.primary} />
            )}
          </TouchableOpacity>
        </View>

        {showEmojiPicker && (
          <View
            style={{
              height: 220,
              backgroundColor: theme.isDark ? '#171B2E' : '#FFFFFF',
              borderTopWidth: 1,
              borderTopColor: theme.isDark ? '#2A2F4F' : '#E6E8F5',
              paddingHorizontal: 12,
              paddingTop: 8,
            }}
          >
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <TouchableOpacity
                onPress={() => setPickerTab('emoji')}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: pickerTab === 'emoji' ? '#4F5FE6' : (theme.isDark ? '#2A2F4F' : '#EEF0F8'),
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '600', color: pickerTab === 'emoji' ? '#FFFFFF' : theme.colors.textSecondary }}>
                  Emojis
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setPickerTab('sticker')}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: pickerTab === 'sticker' ? '#4F5FE6' : (theme.isDark ? '#2A2F4F' : '#EEF0F8'),
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '600', color: pickerTab === 'sticker' ? '#FFFFFF' : theme.colors.textSecondary }}>
                  Stickers
                </Text>
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
              {pickerTab === 'emoji'
                ? QUICK_EMOJIS.map((emoji) => (
                    <TouchableOpacity
                      key={emoji}
                      onPress={() => setText((prev) => prev + emoji)}
                      style={{ width: '11%', alignItems: 'center', paddingVertical: 6 }}
                    >
                      <Text style={{ fontSize: 24 }}>{emoji}</Text>
                    </TouchableOpacity>
                  ))
                : QUICK_STICKERS.map((sticker) => (
                    <TouchableOpacity
                      key={sticker}
                      onPress={() => {
                        onSendMessage(sticker);
                        setShowEmojiPicker(false);
                      }}
                      style={{
                        width: '22%',
                        alignItems: 'center',
                        paddingVertical: 10,
                        borderRadius: 14,
                        backgroundColor: theme.isDark ? '#2A2F4F' : '#F7F8FF',
                      }}
                    >
                      <Text style={{ fontSize: 32 }}>{sticker}</Text>
                    </TouchableOpacity>
                  ))}
            </View>
          </View>
        )}
      </View>

      {/* Attachment Options Bottom Sheet */}
      <BottomSheet
        visible={showAttachSheet}
        onClose={() => setShowAttachSheet(false)}
        title="Share"
        subtitle="Send a photo, file or your location"
      >
        <AttachmentGrid options={attachOptions} />
      </BottomSheet>
    </>
  );
};
