export type MeetSafeStatus =
  | 'ACTIVE'
  | 'AWAITING_CHECKIN'
  | 'EMERGENCY_ALERT'
  | 'COMPLETED'
  | 'CANCELLED';

export interface MeetSafeSession {
  id: string;
  userId: string;
  userName?: string;
  userProfileImage?: string;
  trustedFriendId: string;
  trustedFriendName?: string;
  trustedFriendProfileImage?: string;
  status: MeetSafeStatus;
  durationMinutes: number;
  note?: string;
  startedAt: string;
  checkinExpectedAt: string;
  checkinDeadline: string;
  secondsRemaining?: number;
  lastLatitude?: number;
  lastLongitude?: number;
  lastAccuracy?: number;
  batteryLevel?: number;
  emergencyTriggered: boolean;
  emergencyTriggeredAt?: string;
  endedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  isInitiator?: boolean;
}

export interface StartMeetSafeRequest {
  trustedFriendId: string;
  durationMinutes: number;
  note?: string;
  initialLatitude?: number;
  initialLongitude?: number;
  initialAccuracy?: number;
  batteryLevel?: number;
}

export interface UpdateLocationRequest {
  latitude: number;
  longitude: number;
  accuracy?: number;
  batteryLevel?: number;
}

export interface ExtendMeetSafeRequest {
  additionalMinutes: number;
}
