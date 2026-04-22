# كحيلان للمشاوير (Kuhaylan for Rides) - PRD

## Overview
Arabic RTL mobile app (Expo React Native) for a drivers community to share rides and chat.

## Tech Stack
- Backend: FastAPI + MongoDB (motor async), JWT Bearer auth
- Frontend: Expo Router, Cairo font, lucide-react-native icons, expo-secure-store
- Language: Arabic primary, RTL layout (I18nManager.forceRTL on native)

## Features Built (v1)
1. **Auth**
   - Phone number login
   - OTP verification (MOCKED: always accepts "123456"; Twilio integration deferred)
   - JWT token stored in SecureStore (native) / localStorage (web)
   - Profile setup (name, car model, car plate)
2. **Rides**
   - Create ride: from address, to address, depart time, seats (1-8), price, notes
   - List all available rides (home tab)
   - Book a ride (1 seat per user, cannot book own ride, capacity enforced)
   - My rides (created / booked segments)
   - Delete own ride
3. **Global Chat**
   - Single room for all drivers
   - Send text messages, polled every 3s
4. **Profile**
   - View user info
   - Edit profile
   - Logout

## Design
- Dark theme: Deep Obsidian (#0A0A0A) + Volt Yellow (#E1FF00)
- Archetype: Performance Pro (night driving friendly)
- Typography: Cairo (Arabic)

## API Endpoints (/api prefix)
- POST /auth/send-otp
- POST /auth/verify-otp
- GET /auth/me
- PUT /auth/profile
- GET/POST /rides
- GET /rides/my, /rides/booked
- POST /rides/{id}/book
- DELETE /rides/{id}
- GET/POST /chat/messages

## Deferred / Future
- Real OTP via Twilio SMS (requires user's Twilio credentials)
- Maps / GPS location
- Payment integration
- Push notifications
- Ride 1-to-1 chat with driver
