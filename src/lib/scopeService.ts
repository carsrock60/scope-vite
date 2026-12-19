import { isFirebaseConfigured } from "@/lib/firebase"
import { firebaseBackend } from "@/lib/firebaseBackend"
import { localBackend } from "@/lib/localBackend"
import type {
  ChatMessage,
  JoinRequest,
  MessageAttachment,
  Room,
  RoomVisibility,
  UserProfile,
  WeeklyQuota,
} from "@/types/scope"

export interface JoinRoomResult {
  status: "joined" | "already_member" | "requested"
  room: Room
}

export interface ScopeBackend {
  mode: "firebase" | "local"

  // Auth
  subscribeAuth: (callback: (user: UserProfile | null) => void) => () => void
  signInWithGoogle: () => Promise<UserProfile>
  signUpWithUsername: (params: {
    username: string
    password: string
    displayName?: string
    email?: string
  }) => Promise<UserProfile>
  signInWithCredentials: (params: {
    identifier: string // username or email
    password: string
  }) => Promise<UserProfile>
  addEmailToAccount: (email: string) => Promise<UserProfile>
  sendPasswordReset: (identifier: string) => Promise<{ sentTo: string }>
  signOut: () => Promise<void>

  // Rooms
  subscribeUserRooms: (
    userId: string,
    callback: (rooms: Room[]) => void
  ) => () => void
  createRoom: (params: {
    name: string
    visibility: RoomVisibility
    host: UserProfile
  }) => Promise<Room>
  searchRooms: (query: string) => Promise<Room[]>
  joinRoomByCode: (code: string, user: UserProfile) => Promise<JoinRoomResult>
  requestOrJoinRoom: (roomId: string, user: UserProfile) => Promise<JoinRoomResult>
  updateRoomVisibility: (
    roomId: string,
    visibility: RoomVisibility,
    hostId: string
  ) => Promise<void>
  leaveRoom: (roomId: string, userId: string) => Promise<void>

  // Join requests (for Partially Public rooms)
  subscribeRoomJoinRequests: (
    roomId: string,
    callback: (requests: JoinRequest[]) => void
  ) => () => void
  subscribeUserPendingRequests: (
    userId: string,
    callback: (requests: JoinRequest[]) => void
  ) => () => void
  respondToJoinRequest: (
    roomId: string,
    request: JoinRequest,
    decision: "approved" | "denied"
  ) => Promise<void>
  simulateJoinRequest?: (roomId: string) => Promise<void>

  // Messages (7-day ephemeral)
  subscribeMessages: (
    roomId: string,
    callback: (messages: ChatMessage[]) => void
  ) => () => void
  sendMessage: (params: {
    roomId: string
    sender: UserProfile
    text: string
    attachment?: MessageAttachment | null
  }) => Promise<void>

  // File uploads (50MB / week rolling quota)
  subscribeWeeklyQuota: (
    userId: string,
    callback: (quota: WeeklyQuota) => void
  ) => () => void
  uploadFile: (params: {
    roomId: string
    user: UserProfile
    file: File
    onProgress?: (percent: number) => void
  }) => Promise<MessageAttachment>
}

export const scopeService: ScopeBackend = isFirebaseConfigured
  ? firebaseBackend
  : localBackend
