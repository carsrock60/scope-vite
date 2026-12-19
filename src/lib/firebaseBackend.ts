import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  verifyBeforeUpdateEmail,
  type User,
} from "firebase/auth"
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore"
import {
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from "firebase/storage"

import { auth, db, googleProvider, storage } from "@/lib/firebase"
import { normalizeUsername } from "@/lib/format"
import type { JoinRoomResult, ScopeBackend } from "@/lib/scopeService"
import {
  SEVEN_DAYS_MS,
  WEEKLY_UPLOAD_LIMIT_BYTES,
  type ChatMessage,
  type JoinRequest,
  type Room,
  type RoomVisibility,
  type UploadRecord,
  type UserProfile,
} from "@/types/scope"

const ALIAS_DOMAIN = "users.scope.local"

function makeAliasEmail(usernameLower: string): string {
  return `${usernameLower}@${ALIAS_DOMAIN}`
}

function isAliasEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.endsWith(`@${ALIAS_DOMAIN}`))
}

function assertFirebase() {
  if (!auth || !db || !storage || !googleProvider) {
    throw new Error("Firebase is not configured. Add VITE_FIREBASE_* keys to .env.")
  }
  return { auth, db, storage, googleProvider }
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis()
  if (typeof value === "number") return value
  return Date.now()
}

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

async function ensureUserProfile(user: User): Promise<UserProfile> {
  const { db } = assertFirebase()
  const userRef = doc(db, "users", user.uid)
  const snap = await getDoc(userRef)

  if (snap.exists()) {
    const data = snap.data()
    return {
      uid: user.uid,
      username: data.username || normalizeUsername(user.displayName || user.uid.slice(0, 8)),
      displayName: data.displayName || user.displayName || data.username || "Member",
      email: data.hasRealEmail ? (user.email ?? data.email ?? null) : null,
      hasRealEmail: Boolean(data.hasRealEmail),
      photoURL: user.photoURL ?? data.photoURL ?? null,
      provider: data.provider === "google" ? "google" : "password",
      createdAt: toMillis(data.createdAt),
    }
  }

  const baseUsername = normalizeUsername(
    user.displayName || user.email?.split("@")[0] || `user_${user.uid.slice(0, 6)}`
  )
  const uniqueUsername = baseUsername.length >= 3 ? baseUsername : `user_${user.uid.slice(0, 6)}`
  const hasReal = Boolean(user.email && !isAliasEmail(user.email))
  const provider = user.providerData.some((p) => p.providerId === "google.com")
    ? "google"
    : "password"

  const profile: UserProfile = {
    uid: user.uid,
    username: uniqueUsername,
    displayName: user.displayName || uniqueUsername,
    email: hasReal ? user.email : null,
    hasRealEmail: hasReal,
    photoURL: user.photoURL ?? null,
    provider,
    createdAt: Date.now(),
  }

  await setDoc(userRef, {
    ...profile,
    authEmail: user.email,
    usernameLower: uniqueUsername.toLowerCase(),
    createdAt: Timestamp.fromMillis(profile.createdAt),
  })

  await setDoc(
    doc(db, "usernames", uniqueUsername.toLowerCase()),
    {
      uid: user.uid,
      username: uniqueUsername,
      authEmail: user.email,
      hasRealEmail: hasReal,
    },
    { merge: true }
  )

  return profile
}

export const firebaseBackend: ScopeBackend = {
  mode: "firebase",

  subscribeAuth(callback) {
    const { auth } = assertFirebase()
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        callback(null)
        return
      }
      try {
        const profile = await ensureUserProfile(user)
        callback(profile)
      } catch {
        callback(null)
      }
    })
  },

  async signInWithGoogle() {
    const { auth, googleProvider } = assertFirebase()
    const result = await signInWithPopup(auth, googleProvider)
    return ensureUserProfile(result.user)
  },

  async signUpWithUsername({ username, password, displayName, email }) {
    const { auth, db } = assertFirebase()
    const cleanUsername = normalizeUsername(username)
    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      throw new Error("Username must be 3–24 characters (letters, numbers, ., _, -).")
    }
    if (password.length < 6) {
      throw new Error("Password must be at least 6 characters.")
    }

    const usernameRef = doc(db, "usernames", cleanUsername)
    const existing = await getDoc(usernameRef)
    if (existing.exists()) {
      throw new Error("That username is already taken.")
    }

    const trimmedEmail = email?.trim() || ""
    const hasRealEmail = trimmedEmail.length > 0
    const authEmail = hasRealEmail ? trimmedEmail : makeAliasEmail(cleanUsername)

    const cred = await createUserWithEmailAndPassword(auth, authEmail, password)
    const finalDisplayName = displayName?.trim() || cleanUsername

    await updateProfile(cred.user, { displayName: finalDisplayName })

    const now = Date.now()
    const profile: UserProfile = {
      uid: cred.user.uid,
      username: cleanUsername,
      displayName: finalDisplayName,
      email: hasRealEmail ? trimmedEmail : null,
      hasRealEmail,
      photoURL: null,
      provider: "password",
      createdAt: now,
    }

    await setDoc(doc(db, "users", cred.user.uid), {
      ...profile,
      authEmail,
      usernameLower: cleanUsername,
      createdAt: Timestamp.fromMillis(now),
    })

    await setDoc(usernameRef, {
      uid: cred.user.uid,
      username: cleanUsername,
      authEmail,
      hasRealEmail,
    })

    return profile
  },

  async signInWithCredentials({ identifier, password }) {
    const { auth, db } = assertFirebase()
    const trimmed = identifier.trim()
    if (!trimmed) throw new Error("Enter your username or email.")

    let authEmail = trimmed
    if (!trimmed.includes("@")) {
      const cleanUsername = normalizeUsername(trimmed)
      const snap = await getDoc(doc(db, "usernames", cleanUsername))
      if (snap.exists() && snap.data().authEmail) {
        authEmail = snap.data().authEmail
      } else {
        authEmail = makeAliasEmail(cleanUsername)
      }
    }

    const cred = await signInWithEmailAndPassword(auth, authEmail, password)
    return ensureUserProfile(cred.user)
  },

  async addEmailToAccount(email: string) {
    const { auth, db } = assertFirebase()
    const currentUser = auth.currentUser
    if (!currentUser) throw new Error("You must be signed in.")

    const trimmed = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      throw new Error("Enter a valid email address.")
    }

    await verifyBeforeUpdateEmail(currentUser, trimmed)

    const userRef = doc(db, "users", currentUser.uid)
    const userSnap = await getDoc(userRef)
    const usernameLower = userSnap.data()?.usernameLower

    await updateDoc(userRef, {
      email: trimmed,
      authEmail: trimmed,
      hasRealEmail: true,
    })

    if (usernameLower) {
      await updateDoc(doc(db, "usernames", usernameLower), {
        authEmail: trimmed,
        hasRealEmail: true,
      })
    }

    return ensureUserProfile(currentUser)
  },

  async sendPasswordReset(identifier: string) {
    const { auth, db } = assertFirebase()
    const trimmed = identifier.trim()
    if (!trimmed) throw new Error("Enter your email or username.")

    let targetEmail = trimmed
    if (!trimmed.includes("@")) {
      const cleanUsername = normalizeUsername(trimmed)
      const snap = await getDoc(doc(db, "usernames", cleanUsername))
      if (!snap.exists()) {
        throw new Error("No account found with that username.")
      }
      const data = snap.data()
      if (!data.hasRealEmail || isAliasEmail(data.authEmail)) {
        throw new Error(
          "This account does not have an email linked yet. Sign in and add an email in Account Settings to enable password resets."
        )
      }
      targetEmail = data.authEmail
    }

    await sendPasswordResetEmail(auth, targetEmail)
    return { sentTo: targetEmail }
  },

  async signOut() {
    const { auth } = assertFirebase()
    await firebaseSignOut(auth)
  },

  subscribeUserRooms(userId, callback) {
    const { db } = assertFirebase()
    const q = query(
      collection(db, "rooms"),
      where("memberIds", "array-contains", userId)
    )
    return onSnapshot(q, (snapshot) => {
      const rooms: Room[] = snapshot.docs
        .map((d) => {
          const data = d.data()
          return {
            id: d.id,
            name: data.name,
            nameLower: data.nameLower,
            code: data.code,
            visibility: data.visibility as RoomVisibility,
            hostId: data.hostId,
            hostName: data.hostName,
            memberIds: data.memberIds || [],
            memberNames: data.memberNames || {},
            createdAt: toMillis(data.createdAt),
            lastMessageText: data.lastMessageText,
            lastMessageAt: data.lastMessageAt ? toMillis(data.lastMessageAt) : undefined,
          }
        })
        .sort((a, b) => (b.lastMessageAt ?? b.createdAt) - (a.lastMessageAt ?? a.createdAt))
      callback(rooms)
    })
  },

  async createRoom({ name, visibility, host }) {
    const { db } = assertFirebase()
    const trimmedName = name.trim()
    if (!trimmedName) throw new Error("Room name is required.")

    let createdRoom: Room | null = null

    for (let attempt = 0; attempt < 8; attempt++) {
      const code = generateSixDigitCode()
      const codeRef = doc(db, "roomCodes", code)
      const roomRef = doc(collection(db, "rooms"))
      const now = Date.now()

      try {
        await runTransaction(db, async (tx) => {
          const existingCode = await tx.get(codeRef)
          if (existingCode.exists()) {
            throw new Error("CODE_COLLISION")
          }

          const roomData: Room = {
            id: roomRef.id,
            name: trimmedName,
            nameLower: trimmedName.toLowerCase(),
            code,
            visibility,
            hostId: host.uid,
            hostName: host.displayName,
            memberIds: [host.uid],
            memberNames: { [host.uid]: host.displayName },
            createdAt: now,
          }

          tx.set(roomRef, {
            ...roomData,
            createdAt: Timestamp.fromMillis(now),
          })
          tx.set(codeRef, {
            roomId: roomRef.id,
            createdAt: Timestamp.fromMillis(now),
          })

          createdRoom = roomData
        })
        break
      } catch (err) {
        if (err instanceof Error && err.message === "CODE_COLLISION") {
          continue
        }
        throw err
      }
    }

    if (!createdRoom) {
      throw new Error("Could not generate a unique 6-digit code. Try again.")
    }

    return createdRoom
  },

  async searchRooms(searchQuery: string) {
    const { db } = assertFirebase()
    const q = query(
      collection(db, "rooms"),
      where("visibility", "in", ["public", "partial"])
    )
    const snap = await getDocs(q)
    const term = searchQuery.trim().toLowerCase()

    return snap.docs
      .map((d) => {
        const data = d.data()
        return {
          id: d.id,
          name: data.name,
          nameLower: data.nameLower || String(data.name || "").toLowerCase(),
          code: data.code,
          visibility: data.visibility as RoomVisibility,
          hostId: data.hostId,
          hostName: data.hostName,
          memberIds: data.memberIds || [],
          memberNames: data.memberNames || {},
          createdAt: toMillis(data.createdAt),
          lastMessageText: data.lastMessageText,
          lastMessageAt: data.lastMessageAt ? toMillis(data.lastMessageAt) : undefined,
        }
      })
      .filter((room) => (term ? room.nameLower.includes(term) : true))
      .sort((a, b) => b.memberIds.length - a.memberIds.length)
  },

  async joinRoomByCode(code: string, user: UserProfile): Promise<JoinRoomResult> {
    const { db } = assertFirebase()
    const trimmed = code.trim()
    if (!/^\d{6}$/.test(trimmed)) {
      throw new Error("Enter a valid 6-digit room code.")
    }

    const codeSnap = await getDoc(doc(db, "roomCodes", trimmed))
    if (!codeSnap.exists()) {
      throw new Error("No chat room found with that 6-digit code.")
    }

    const roomId = codeSnap.data().roomId as string
    return this.requestOrJoinRoom(roomId, user)
  },

  async requestOrJoinRoom(roomId: string, user: UserProfile): Promise<JoinRoomResult> {
    const { db } = assertFirebase()
    const roomRef = doc(db, "rooms", roomId)
    const snap = await getDoc(roomRef)
    if (!snap.exists()) {
      throw new Error("Room not found.")
    }

    const data = snap.data()
    const room: Room = {
      id: snap.id,
      name: data.name,
      nameLower: data.nameLower,
      code: data.code,
      visibility: data.visibility as RoomVisibility,
      hostId: data.hostId,
      hostName: data.hostName,
      memberIds: data.memberIds || [],
      memberNames: data.memberNames || {},
      createdAt: toMillis(data.createdAt),
      lastMessageText: data.lastMessageText,
      lastMessageAt: data.lastMessageAt ? toMillis(data.lastMessageAt) : undefined,
    }

    if (room.memberIds.includes(user.uid)) {
      return { status: "already_member", room }
    }

    if (room.visibility === "partial") {
      const reqRef = doc(db, "rooms", roomId, "joinRequests", user.uid)
      await setDoc(reqRef, {
        roomId,
        roomName: room.name,
        userId: user.uid,
        username: user.username,
        displayName: user.displayName,
        status: "pending",
        createdAt: Timestamp.fromMillis(Date.now()),
      })
      return { status: "requested", room }
    }

    await updateDoc(roomRef, {
      memberIds: arrayUnion(user.uid),
      [`memberNames.${user.uid}`]: user.displayName,
    })

    return {
      status: "joined",
      room: {
        ...room,
        memberIds: [...room.memberIds, user.uid],
        memberNames: { ...room.memberNames, [user.uid]: user.displayName },
      },
    }
  },

  async updateRoomVisibility(roomId, visibility, hostId) {
    const { db } = assertFirebase()
    const roomRef = doc(db, "rooms", roomId)
    const snap = await getDoc(roomRef)
    if (!snap.exists() || snap.data().hostId !== hostId) {
      throw new Error("Only the room host can change visibility.")
    }
    await updateDoc(roomRef, { visibility })
  },

  async leaveRoom(roomId, userId) {
    const { db } = assertFirebase()
    const roomRef = doc(db, "rooms", roomId)
    await updateDoc(roomRef, {
      memberIds: arrayRemove(userId),
      [`memberNames.${userId}`]: deleteField(),
    })
  },

  subscribeRoomJoinRequests(roomId, callback) {
    const { db } = assertFirebase()
    const q = query(
      collection(db, "rooms", roomId, "joinRequests"),
      where("status", "==", "pending")
    )
    return onSnapshot(q, (snap) => {
      const list: JoinRequest[] = snap.docs
        .map((d) => {
          const data = d.data()
          return {
            id: d.id,
            roomId: data.roomId,
            roomName: data.roomName,
            userId: data.userId,
            username: data.username,
            displayName: data.displayName,
            status: data.status,
            createdAt: toMillis(data.createdAt),
          }
        })
        .sort((a, b) => b.createdAt - a.createdAt)
      callback(list)
    })
  },

  subscribeUserPendingRequests(userId, callback) {
    // In Firebase mode, track pending requests created during session or via rooms
    // (Collection group query requires an index; we keep this lightweight)
    void userId
    callback([])
    return () => {}
  },

  async respondToJoinRequest(roomId, request, decision) {
    const { db } = assertFirebase()
    const reqRef = doc(db, "rooms", roomId, "joinRequests", request.id)
    await updateDoc(reqRef, { status: decision })

    if (decision === "approved") {
      const roomRef = doc(db, "rooms", roomId)
      await updateDoc(roomRef, {
        memberIds: arrayUnion(request.userId),
        [`memberNames.${request.userId}`]: request.displayName,
      })
    }
  },

  subscribeMessages(roomId, callback) {
    const { db } = assertFirebase()
    // Query only non-expired messages AND also filter client-side where expiresAt > now
    // because Firestore TTL deletes expired items in background batches (up to 24h lag).
    const q = query(
      collection(db, "rooms", roomId, "messages"),
      where("expiresAt", ">", Timestamp.now()),
      orderBy("expiresAt", "asc")
    )

    let latestMessages: ChatMessage[] = []

    const emitFiltered = () => {
      const now = Date.now()
      const valid = latestMessages
        .filter((msg) => msg.expiresAt > now)
        .sort((a, b) => a.createdAt - b.createdAt)
      callback(valid)
    }

    const unsub = onSnapshot(q, (snap) => {
      latestMessages = snap.docs.map((d) => {
        const data = d.data()
        return {
          id: d.id,
          roomId,
          senderId: data.senderId,
          senderName: data.senderName,
          senderUsername: data.senderUsername,
          text: data.text || "",
          attachment: data.attachment || null,
          createdAt: toMillis(data.createdAt),
          expiresAt: toMillis(data.expiresAt),
        }
      })
      emitFiltered()
    })

    // Re-filter every 30s so messages that cross the 7-day mark vanish immediately
    const interval = window.setInterval(emitFiltered, 30_000)

    return () => {
      unsub()
      window.clearInterval(interval)
    }
  },

  async sendMessage({ roomId, sender, text, attachment }) {
    const { db } = assertFirebase()
    const trimmed = text.trim()
    if (!trimmed && !attachment) return

    const now = Date.now()
    const expiresAt = now + SEVEN_DAYS_MS

    await addDoc(collection(db, "rooms", roomId, "messages"), {
      roomId,
      senderId: sender.uid,
      senderName: sender.displayName,
      senderUsername: sender.username,
      text: trimmed,
      attachment: attachment || null,
      createdAt: Timestamp.fromMillis(now),
      expiresAt: Timestamp.fromMillis(expiresAt),
    })

    await updateDoc(doc(db, "rooms", roomId), {
      lastMessageText: trimmed || (attachment ? `Uploaded ${attachment.name}` : ""),
      lastMessageAt: Timestamp.fromMillis(now),
    })
  },

  subscribeWeeklyQuota(userId, callback) {
    const { db } = assertFirebase()
    const q = query(
      collection(db, "users", userId, "uploads"),
      where("expiresAt", ">", Timestamp.now()),
      orderBy("expiresAt", "desc")
    )

    let latestUploads: UploadRecord[] = []

    const emitQuota = () => {
      const now = Date.now()
      const activeUploads = latestUploads.filter((u) => u.expiresAt > now)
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

    const unsub = onSnapshot(q, (snap) => {
      latestUploads = snap.docs.map((d) => {
        const data = d.data()
        return {
          id: d.id,
          userId,
          roomId: data.roomId,
          fileName: data.fileName,
          sizeBytes: Number(data.sizeBytes) || 0,
          createdAt: toMillis(data.createdAt),
          expiresAt: toMillis(data.expiresAt),
        }
      })
      emitQuota()
    })

    const interval = window.setInterval(emitQuota, 30_000)
    return () => {
      unsub()
      window.clearInterval(interval)
    }
  },

  async uploadFile({ roomId, user, file, onProgress }) {
    const { db, storage } = assertFirebase()

    // Check current rolling 7-day quota before uploading
    const quotaSnap = await getDocs(
      query(
        collection(db, "users", user.uid, "uploads"),
        where("expiresAt", ">", Timestamp.now())
      )
    )
    const now = Date.now()
    const usedBytes = quotaSnap.docs
      .map((d) => d.data())
      .filter((d) => toMillis(d.expiresAt) > now)
      .reduce((sum, d) => sum + (Number(d.sizeBytes) || 0), 0)

    if (usedBytes + file.size > WEEKLY_UPLOAD_LIMIT_BYTES) {
      const remainingMb = Math.max(
        0,
        (WEEKLY_UPLOAD_LIMIT_BYTES - usedBytes) / (1024 * 1024)
      ).toFixed(1)
      throw new Error(
        `Upload exceeds your 50 MB weekly limit (${remainingMb} MB remaining this week).`
      )
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_")
    const storagePath = `rooms/${roomId}/${user.uid}/${now}_${safeName}`
    const fileRef = ref(storage, storagePath)
    const uploadTask = uploadBytesResumable(fileRef, file)

    const url = await new Promise<string>((resolve, reject) => {
      uploadTask.on(
        "state_changed",
        (snapshot) => {
          const pct = Math.round(
            (snapshot.bytesTransferred / Math.max(1, snapshot.totalBytes)) * 100
          )
          onProgress?.(pct)
        },
        (error) => reject(error),
        async () => {
          const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref)
          resolve(downloadUrl)
        }
      )
    })

    const expiresAt = now + SEVEN_DAYS_MS
    await addDoc(collection(db, "users", user.uid, "uploads"), {
      userId: user.uid,
      roomId,
      fileName: file.name,
      sizeBytes: file.size,
      createdAt: Timestamp.fromMillis(now),
      expiresAt: Timestamp.fromMillis(expiresAt),
    })

    return {
      name: file.name,
      sizeBytes: file.size,
      contentType: file.type || "application/octet-stream",
      url,
      storagePath,
    }
  },
}
