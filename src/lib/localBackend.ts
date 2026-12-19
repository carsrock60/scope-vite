import { normalizeUsername } from "@/lib/format"
import type { JoinRoomResult, ScopeBackend } from "@/lib/scopeService"
import {
  SEVEN_DAYS_MS,
  WEEKLY_UPLOAD_LIMIT_BYTES,
  type ChatMessage,
  type JoinRequest,
  type MessageAttachment,
  type Room,
  type UploadRecord,
  type UserProfile,
} from "@/types/scope"

interface LocalAccount extends UserProfile {
  password?: string
}

interface LocalStore {
  accounts: Record<string, LocalAccount>
  currentUserId: string | null
  rooms: Record<string, Room>
  messages: Record<string, ChatMessage[]>
  joinRequests: Record<string, JoinRequest[]>
  uploads: Record<string, UploadRecord[]>
}

const STORAGE_KEY = "scope_local_preview_v1"
const listeners = new Set<() => void>()

function emitChange() {
  listeners.forEach((fn) => fn())
}

function createInitialStore(): LocalStore {
  const now = Date.now()
  const hour = 60 * 60 * 1000
  const day = 24 * hour

  const hostMaya: LocalAccount = {
    uid: "seed_maya",
    username: "maya.chen",
    displayName: "Maya Chen",
    email: "maya@scope.demo",
    hasRealEmail: true,
    photoURL: null,
    provider: "google",
    createdAt: now - 14 * day,
  }

  const hostDevon: LocalAccount = {
    uid: "seed_devon",
    username: "devon.k",
    displayName: "Devon K.",
    email: "devon@scope.demo",
    hasRealEmail: true,
    photoURL: null,
    provider: "password",
    createdAt: now - 10 * day,
  }

  const publicRoom: Room = {
    id: "room_design_crit",
    name: "Design Critique",
    nameLower: "design critique",
    code: "482910",
    visibility: "public",
    hostId: hostMaya.uid,
    hostName: hostMaya.displayName,
    memberIds: [hostMaya.uid, hostDevon.uid],
    memberNames: {
      [hostMaya.uid]: hostMaya.displayName,
      [hostDevon.uid]: hostDevon.displayName,
    },
    createdAt: now - 3 * day,
    lastMessageText: "Everything here auto-clears after 7 days—drop rough drafts freely.",
    lastMessageAt: now - 18 * 60 * 1000,
  }

  const partialRoom: Room = {
    id: "room_product_council",
    name: "Product Council",
    nameLower: "product council",
    code: "739104",
    visibility: "partial",
    hostId: hostDevon.uid,
    hostName: hostDevon.displayName,
    memberIds: [hostDevon.uid, hostMaya.uid],
    memberNames: {
      [hostDevon.uid]: hostDevon.displayName,
      [hostMaya.uid]: hostMaya.displayName,
    },
    createdAt: now - 2 * day,
    lastMessageText: "Host approval is on—reviewing Q3 scope notes.",
    lastMessageAt: now - 2 * hour,
  }

  const privateRoom: Room = {
    id: "room_secret_sprint",
    name: "Quiet Sprint",
    nameLower: "quiet sprint",
    code: "905317",
    visibility: "private",
    hostId: hostMaya.uid,
    hostName: hostMaya.displayName,
    memberIds: [hostMaya.uid],
    memberNames: {
      [hostMaya.uid]: hostMaya.displayName,
    },
    createdAt: now - 1 * day,
    lastMessageText: "Private room—only reachable with code 905317.",
    lastMessageAt: now - 4 * hour,
  }

  return {
    accounts: {
      [hostMaya.uid]: hostMaya,
      [hostDevon.uid]: hostDevon,
    },
    currentUserId: null,
    rooms: {
      [publicRoom.id]: publicRoom,
      [partialRoom.id]: partialRoom,
      [privateRoom.id]: privateRoom,
    },
    messages: {
      [publicRoom.id]: [
        {
          // Intentionally expired (>7 days old) to verify client-side `expiresAt > now` filter hides it!
          id: "msg_expired_demo",
          roomId: publicRoom.id,
          senderId: hostMaya.uid,
          senderName: hostMaya.displayName,
          senderUsername: hostMaya.username,
          text: "This expired message should never render.",
          createdAt: now - 8 * day,
          expiresAt: now - 1 * day,
        },
        {
          id: "msg_1",
          roomId: publicRoom.id,
          senderId: hostMaya.uid,
          senderName: hostMaya.displayName,
          senderUsername: hostMaya.username,
          text: "Welcome to Design Critique. Share works-in-progress, layouts, or typography experiments.",
          createdAt: now - 2 * hour,
          expiresAt: now - 2 * hour + SEVEN_DAYS_MS,
        },
        {
          id: "msg_2",
          roomId: publicRoom.id,
          senderId: hostDevon.uid,
          senderName: hostDevon.displayName,
          senderUsername: hostDevon.username,
          text: "Love the crisp Mist + Lime palette. Feels calm for long threads.",
          createdAt: now - 52 * 60 * 1000,
          expiresAt: now - 52 * 60 * 1000 + SEVEN_DAYS_MS,
        },
        {
          id: "msg_3",
          roomId: publicRoom.id,
          senderId: hostMaya.uid,
          senderName: hostMaya.displayName,
          senderUsername: hostMaya.username,
          text: "Everything here auto-clears after 7 days—drop rough drafts freely.",
          createdAt: now - 18 * 60 * 1000,
          expiresAt: now - 18 * 60 * 1000 + SEVEN_DAYS_MS,
        },
      ],
      [partialRoom.id]: [
        {
          id: "msg_p1",
          roomId: partialRoom.id,
          senderId: hostDevon.uid,
          senderName: hostDevon.displayName,
          senderUsername: hostDevon.username,
          text: "Host approval is on—reviewing Q3 scope notes.",
          createdAt: now - 2 * hour,
          expiresAt: now - 2 * hour + SEVEN_DAYS_MS,
        },
      ],
      [privateRoom.id]: [
        {
          id: "msg_s1",
          roomId: privateRoom.id,
          senderId: hostMaya.uid,
          senderName: hostMaya.displayName,
          senderUsername: hostMaya.username,
          text: "Private room—only reachable with code 905317.",
          createdAt: now - 4 * hour,
          expiresAt: now - 4 * hour + SEVEN_DAYS_MS,
        },
      ],
    },
    joinRequests: {},
    uploads: {},
  }
}

function readStore(): LocalStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const initial = createInitialStore()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial))
      return initial
    }
    return JSON.parse(raw) as LocalStore
  } catch {
    return createInitialStore()
  }
}

function writeStore(store: LocalStore) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  emitChange()
}

function stripPassword(acc: LocalAccount): UserProfile {
  const { password: _password, ...profile } = acc
  void _password
  return profile
}

function generateUniqueCode(rooms: Record<string, Room>): string {
  const existing = new Set(Object.values(rooms).map((r) => r.code))
  for (let i = 0; i < 50; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000))
    if (!existing.has(code)) return code
  }
  return String(Math.floor(100000 + Math.random() * 900000))
}

export const localBackend: ScopeBackend = {
  mode: "local",

  subscribeAuth(callback) {
    const notify = () => {
      const store = readStore()
      if (!store.currentUserId) {
        callback(null)
        return
      }
      const acc = store.accounts[store.currentUserId]
      callback(acc ? stripPassword(acc) : null)
    }
    notify()
    listeners.add(notify)
    return () => {
      listeners.delete(notify)
    }
  },

  async signInWithGoogle() {
    const store = readStore()
    const uid = "local_google_user"
    let acc = store.accounts[uid]
    if (!acc) {
      acc = {
        uid,
        username: "alex.rivera",
        displayName: "Alex Rivera",
        email: "alex.rivera@gmail.com",
        hasRealEmail: true,
        photoURL: null,
        provider: "google",
        createdAt: Date.now(),
      }
      store.accounts[uid] = acc
      // Join the seeded Public room so first-time preview feels alive immediately
      const pub = store.rooms["room_design_crit"]
      if (pub && !pub.memberIds.includes(uid)) {
        pub.memberIds.push(uid)
        pub.memberNames[uid] = acc.displayName
      }
    }
    store.currentUserId = uid
    writeStore(store)
    return stripPassword(acc)
  },

  async signUpWithUsername({ username, password, displayName, email }) {
    const store = readStore()
    const clean = normalizeUsername(username)
    if (clean.length < 3 || clean.length > 24) {
      throw new Error("Username must be 3–24 characters (letters, numbers, ., _, -).")
    }
    if (password.length < 6) {
      throw new Error("Password must be at least 6 characters.")
    }

    const exists = Object.values(store.accounts).some(
      (a) => a.username.toLowerCase() === clean
    )
    if (exists) {
      throw new Error("That username is already taken.")
    }

    const trimmedEmail = email?.trim().toLowerCase() || ""
    const uid = `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const acc: LocalAccount = {
      uid,
      username: clean,
      displayName: displayName?.trim() || clean,
      email: trimmedEmail || null,
      hasRealEmail: trimmedEmail.length > 0,
      photoURL: null,
      provider: "password",
      password,
      createdAt: Date.now(),
    }

    store.accounts[uid] = acc
    store.currentUserId = uid

    const pub = store.rooms["room_design_crit"]
    if (pub && !pub.memberIds.includes(uid)) {
      pub.memberIds.push(uid)
      pub.memberNames[uid] = acc.displayName
    }

    writeStore(store)
    return stripPassword(acc)
  },

  async signInWithCredentials({ identifier, password }) {
    const store = readStore()
    const term = identifier.trim().toLowerCase()
    if (!term) throw new Error("Enter your username or email.")

    const found = Object.values(store.accounts).find(
      (a) =>
        a.username.toLowerCase() === term ||
        (a.email && a.email.toLowerCase() === term)
    )

    if (!found || (found.password && found.password !== password)) {
      throw new Error("Invalid username/email or password.")
    }

    store.currentUserId = found.uid
    writeStore(store)
    return stripPassword(found)
  },

  async addEmailToAccount(email: string) {
    const store = readStore()
    const trimmed = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      throw new Error("Enter a valid email address.")
    }
    if (!store.currentUserId || !store.accounts[store.currentUserId]) {
      throw new Error("You must be signed in.")
    }
    const acc = store.accounts[store.currentUserId]
    acc.email = trimmed
    acc.hasRealEmail = true
    writeStore(store)
    return stripPassword(acc)
  },

  async sendPasswordReset(identifier: string) {
    const store = readStore()
    const term = identifier.trim().toLowerCase()
    if (!term) throw new Error("Enter your email or username.")

    const found = Object.values(store.accounts).find(
      (a) =>
        a.username.toLowerCase() === term ||
        (a.email && a.email.toLowerCase() === term)
    )

    if (term.includes("@")) {
      return { sentTo: term }
    }
    if (!found) {
      throw new Error("No account found with that username.")
    }
    if (!found.hasRealEmail || !found.email) {
      throw new Error(
        "This account does not have an email linked yet. Sign in and add an email in Account Settings to enable password resets."
      )
    }
    return { sentTo: found.email }
  },

  async signOut() {
    const store = readStore()
    store.currentUserId = null
    writeStore(store)
  },

  subscribeUserRooms(userId, callback) {
    const notify = () => {
      const store = readStore()
      const rooms = Object.values(store.rooms)
        .filter((r) => r.memberIds.includes(userId))
        .sort(
          (a, b) =>
            (b.lastMessageAt ?? b.createdAt) - (a.lastMessageAt ?? a.createdAt)
        )
      callback(rooms)
    }
    notify()
    listeners.add(notify)
    return () => {
      listeners.delete(notify)
    }
  },

  async createRoom({ name, visibility, host }) {
    const store = readStore()
    const trimmed = name.trim()
    if (!trimmed) throw new Error("Room name is required.")

    const id = `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const code = generateUniqueCode(store.rooms)
    const now = Date.now()

    const room: Room = {
      id,
      name: trimmed,
      nameLower: trimmed.toLowerCase(),
      code,
      visibility,
      hostId: host.uid,
      hostName: host.displayName,
      memberIds: [host.uid],
      memberNames: { [host.uid]: host.displayName },
      createdAt: now,
    }

    store.rooms[id] = room
    store.messages[id] = []
    writeStore(store)
    return room
  },

  async searchRooms(queryText: string) {
    const store = readStore()
    const term = queryText.trim().toLowerCase()
    return Object.values(store.rooms)
      .filter((r) => r.visibility === "public" || r.visibility === "partial")
      .filter((r) => (term ? r.nameLower.includes(term) : true))
      .sort((a, b) => b.memberIds.length - a.memberIds.length)
  },

  async joinRoomByCode(code: string, user: UserProfile): Promise<JoinRoomResult> {
    const store = readStore()
    const trimmed = code.trim()
    if (!/^\d{6}$/.test(trimmed)) {
      throw new Error("Enter a valid 6-digit room code.")
    }
    const found = Object.values(store.rooms).find((r) => r.code === trimmed)
    if (!found) {
      throw new Error("No chat room found with that 6-digit code.")
    }
    return this.requestOrJoinRoom(found.id, user)
  },

  async requestOrJoinRoom(roomId: string, user: UserProfile): Promise<JoinRoomResult> {
    const store = readStore()
    const room = store.rooms[roomId]
    if (!room) throw new Error("Room not found.")

    if (room.memberIds.includes(user.uid)) {
      return { status: "already_member", room }
    }

    if (room.visibility === "partial") {
      const list = store.joinRequests[roomId] || []
      const existing = list.find((r) => r.userId === user.uid)
      if (existing) {
        existing.status = "pending"
        existing.createdAt = Date.now()
      } else {
        list.push({
          id: `req_${user.uid}`,
          roomId,
          roomName: room.name,
          userId: user.uid,
          username: user.username,
          displayName: user.displayName,
          status: "pending",
          createdAt: Date.now(),
        })
      }
      store.joinRequests[roomId] = list
      writeStore(store)
      return { status: "requested", room }
    }

    room.memberIds.push(user.uid)
    room.memberNames[user.uid] = user.displayName
    writeStore(store)
    return { status: "joined", room }
  },

  async updateRoomVisibility(roomId, visibility, hostId) {
    const store = readStore()
    const room = store.rooms[roomId]
    if (!room || room.hostId !== hostId) {
      throw new Error("Only the room host can change visibility.")
    }
    room.visibility = visibility
    writeStore(store)
  },

  async leaveRoom(roomId, userId) {
    const store = readStore()
    const room = store.rooms[roomId]
    if (!room) return
    room.memberIds = room.memberIds.filter((id) => id !== userId)
    delete room.memberNames[userId]
    writeStore(store)
  },

  subscribeRoomJoinRequests(roomId, callback) {
    const notify = () => {
      const store = readStore()
      const list = (store.joinRequests[roomId] || [])
        .filter((r) => r.status === "pending")
        .sort((a, b) => b.createdAt - a.createdAt)
      callback(list)
    }
    notify()
    listeners.add(notify)
    return () => {
      listeners.delete(notify)
    }
  },

  subscribeUserPendingRequests(userId, callback) {
    const notify = () => {
      const store = readStore()
      const all: JoinRequest[] = []
      Object.values(store.joinRequests).forEach((list) => {
        list.forEach((req) => {
          if (req.userId === userId && req.status === "pending") {
            all.push(req)
          }
        })
      })
      callback(all)
    }
    notify()
    listeners.add(notify)
    return () => {
      listeners.delete(notify)
    }
  },

  async respondToJoinRequest(roomId, request, decision) {
    const store = readStore()
    const list = store.joinRequests[roomId] || []
    const item = list.find((r) => r.id === request.id)
    if (item) {
      item.status = decision
    }
    if (decision === "approved") {
      const room = store.rooms[roomId]
      if (room && !room.memberIds.includes(request.userId)) {
        room.memberIds.push(request.userId)
        room.memberNames[request.userId] = request.displayName
      }
    }
    writeStore(store)
  },

  async simulateJoinRequest(roomId: string) {
    const store = readStore()
    const room = store.rooms[roomId]
    if (!room) return
    const sampleNames = [
      { uid: "sim_priya", username: "priya.nair", displayName: "Priya Nair" },
      { uid: "sim_lucas", username: "lucas.m", displayName: "Lucas M." },
      { uid: "sim_hana", username: "hana.sato", displayName: "Hana Sato" },
    ]
    const list = store.joinRequests[roomId] || []
    const nextCandidate =
      sampleNames.find(
        (c) =>
          !room.memberIds.includes(c.uid) &&
          !list.some((r) => r.userId === c.uid && r.status === "pending")
      ) || {
        uid: `sim_${Date.now()}`,
        username: `guest_${Math.floor(10 + Math.random() * 89)}`,
        displayName: `Guest ${Math.floor(10 + Math.random() * 89)}`,
      }

    list.push({
      id: `req_${nextCandidate.uid}_${Date.now()}`,
      roomId,
      roomName: room.name,
      userId: nextCandidate.uid,
      username: nextCandidate.username,
      displayName: nextCandidate.displayName,
      status: "pending",
      createdAt: Date.now(),
    })
    store.joinRequests[roomId] = list
    writeStore(store)
  },

  subscribeMessages(roomId, callback) {
    const notify = () => {
      const store = readStore()
      const now = Date.now()
      // Always filter out expired messages where expiresAt <= now
      const valid = (store.messages[roomId] || [])
        .filter((msg) => msg.expiresAt > now)
        .sort((a, b) => a.createdAt - b.createdAt)
      callback(valid)
    }
    notify()
    listeners.add(notify)
    const interval = window.setInterval(notify, 30_000)
    return () => {
      listeners.delete(notify)
      window.clearInterval(interval)
    }
  },

  async sendMessage({ roomId, sender, text, attachment }) {
    const store = readStore()
    const trimmed = text.trim()
    if (!trimmed && !attachment) return

    const now = Date.now()
    const msg: ChatMessage = {
      id: `msg_${now}_${Math.random().toString(36).slice(2, 6)}`,
      roomId,
      senderId: sender.uid,
      senderName: sender.displayName,
      senderUsername: sender.username,
      text: trimmed,
      attachment: attachment || null,
      createdAt: now,
      expiresAt: now + SEVEN_DAYS_MS,
    }

    store.messages[roomId] = [...(store.messages[roomId] || []), msg]
    const room = store.rooms[roomId]
    if (room) {
      room.lastMessageText =
        trimmed || (attachment ? `Uploaded ${attachment.name}` : "")
      room.lastMessageAt = now
    }
    writeStore(store)
  },

  subscribeWeeklyQuota(userId, callback) {
    const notify = () => {
      const store = readStore()
      const now = Date.now()
      const activeUploads = (store.uploads[userId] || []).filter(
        (u) => u.expiresAt > now
      )
      const usedBytes = activeUploads.reduce((sum, u) => sum + u.sizeBytes, 0)
      const remainingBytes = Math.max(0, WEEKLY_UPLOAD_LIMIT_BYTES - usedBytes)
      const percentUsed = Math.min(
        100,
        (usedBytes / WEEKLY_UPLOAD_LIMIT_BYTES) * 100
      )
      callback({
        usedBytes,
        limitBytes: WEEKLY_UPLOAD_LIMIT_BYTES,
        remainingBytes,
        percentUsed,
        activeUploads,
      })
    }
    notify()
    listeners.add(notify)
    const interval = window.setInterval(notify, 30_000)
    return () => {
      listeners.delete(notify)
      window.clearInterval(interval)
    }
  },

  async uploadFile({ roomId, user, file, onProgress }) {
    const store = readStore()
    const now = Date.now()
    const activeUploads = (store.uploads[user.uid] || []).filter(
      (u) => u.expiresAt > now
    )
    const usedBytes = activeUploads.reduce((sum, u) => sum + u.sizeBytes, 0)

    if (usedBytes + file.size > WEEKLY_UPLOAD_LIMIT_BYTES) {
      const remainingMb = Math.max(
        0,
        (WEEKLY_UPLOAD_LIMIT_BYTES - usedBytes) / (1024 * 1024)
      ).toFixed(1)
      throw new Error(
        `Upload exceeds your 50 MB weekly limit (${remainingMb} MB remaining this week).`
      )
    }

    onProgress?.(35)
    let url: string
    if (file.type.startsWith("image/") && file.size <= 1.5 * 1024 * 1024) {
      url = await new Promise<string>((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result || ""))
        reader.onerror = () => resolve(URL.createObjectURL(file))
        reader.readAsDataURL(file)
      })
    } else {
      url = URL.createObjectURL(file)
    }
    onProgress?.(100)

    const record: UploadRecord = {
      id: `up_${now}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.uid,
      roomId,
      fileName: file.name,
      sizeBytes: file.size,
      createdAt: now,
      expiresAt: now + SEVEN_DAYS_MS,
    }

    store.uploads[user.uid] = [record, ...activeUploads]
    writeStore(store)

    const attachment: MessageAttachment = {
      name: file.name,
      sizeBytes: file.size,
      contentType: file.type || "application/octet-stream",
      url,
      storagePath: `local/${roomId}/${user.uid}/${file.name}`,
    }

    return attachment
  },
}
