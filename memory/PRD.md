# كحيلان للمشاوير (Kuhaylan for Rides) - PRD

## Overview
Arabic RTL mobile app (Expo React Native) for a drivers community to share rides and chat.

## Tech Stack
- Backend: FastAPI + MongoDB (motor async), JWT Bearer auth, httpx for Expo Push
- Frontend: Expo Router, Cairo font, lucide-react-native, expo-secure-store, expo-notifications, expo-image-picker, expo-av
- Language: Arabic primary, RTL layout

## Features (v3)
1. **Auth** — phone+OTP (MOCKED dummy 123456), JWT, profile setup (name/car)
2. **Rides** — create/list/book/delete, capacity+own-ride checks, my rides segmented
3. **WhatsApp-style Private Chat**
   - 1-to-1 conversations with contact list
   - Last message preview + time + unread badge
   - Read receipts (✓ sent / ✓✓ read)
   - Image messages (base64 via expo-image-picker)
   - Voice messages (expo-av) with playback
   - Typing indicator ("يكتب الآن...")
4. **Push Notifications (Expo Push API — free, no keys needed)**
   - New private message → notify recipient with sender name + preview
   - New ride booking → notify driver with rider name + route
   - Ride cancelled → notify all bookers
   - Registration on login (native only; web skipped)
   - In-app banner while foregrounded via setNotificationHandler

## API Endpoints (/api prefix)
- POST /auth/send-otp, POST /auth/verify-otp, GET /auth/me, PUT /auth/profile
- POST /notifications/register { token }
- GET/POST /rides, GET /rides/my, GET /rides/booked, POST /rides/{id}/book, DELETE /rides/{id}
- GET /chat/drivers, GET/POST /chat/conversations, GET/POST /chat/conversations/{id}/messages
- POST /chat/conversations/{id}/read, POST+GET /chat/conversations/{id}/typing

## MOCKED / Deferred
- OTP via SMS: MOCKED with fixed code 123456 (Twilio deferred per user)
- Push only works on native devices (Expo Go iOS or dev builds); web gracefully no-ops

## Deployment
- Currently live on preview URL.
- For production: user clicks **Deploy** in Emergent UI.
