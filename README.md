# Scope

Ephemeral chat rooms with unique 6-digit codes, three visibility tiers, 7-day automatic message expiration, and a 50 MB/week file upload allowance.

## Running Locally

```bash
npm install
npm run dev
```

Without a `.env` file, Scope runs automatically in **Local Preview Mode** (using browser `localStorage`) so you can test every feature immediately.

## Connecting Firebase

1. Create a Firebase project and enable:
   - **Authentication**: Google (OAuth 2.0) and Email/Password providers.
   - **Cloud Firestore**: Deploy `firestore.rules` and `firestore.indexes.json`.
   - **Firebase Storage**: Deploy `storage.rules`.
2. Copy `.env.example` to `.env` and paste your Firebase web app config values (`VITE_FIREBASE_*`).
3. Enable **Firestore TTL** on the `expiresAt` field for both `messages` and `uploads` collection groups (included in `firestore.indexes.json`, or enable via Firebase Console → Firestore → Time-to-live). Scope also filters `expiresAt > now` in app code so expired messages disappear immediately even before Firestore's background TTL batch runs.
