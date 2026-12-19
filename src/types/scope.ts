export type RoomVisibility = "public" | "partial" | "private"

export interface UserProfile {
  uid: string
  username: string
  displayName: string
  email: string | null
  hasRealEmail: boolean
  photoURL: string | null
  provider: "google" | "password"
  createdAt: number
}

export interface Room {
  id: string
  name: string
  nameLower: string
  code: string // 6-digit unique numeric string
  visibility: RoomVisibility
  hostId: string
  hostName: string
  memberIds: string[]
  memberNames: Record<string, string>
  createdAt: number
  lastMessageText?: string
  lastMessageAt?: number
}

export interface JoinRequest {
  id: string
  roomId: string
  roomName: string
  userId: string
  username: string
  displayName: string
  status: "pending" | "approved" | "denied"
  createdAt: number
}

export interface MessageAttachment {
  name: string
  sizeBytes: number
  contentType: string
  url: string
  storagePath: string
}

export interface ChatMessage {
  id: string
  roomId: string
  senderId: string
  senderName: string
  senderUsername: string
  text: string
  attachment?: MessageAttachment | null
  createdAt: number
  /** Timestamp (ms) exactly 7 days after createdAt. Used by Firestore TTL + client filter. */
  expiresAt: number
}

export interface UploadRecord {
  id: string
  userId: string
  roomId: string
  fileName: string
  sizeBytes: number
  createdAt: number
  expiresAt: number
}

export interface WeeklyQuota {
  usedBytes: number
  limitBytes: number
  remainingBytes: number
  percentUsed: number
  activeUploads: UploadRecord[]
}

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000
export const WEEKLY_UPLOAD_LIMIT_BYTES = 50 * 1024 * 1024 // 50 MB
