# SV Prime mobile app

The React Native (Expo) app for apartment members. It uses the same server, accounts and data as the website.

## Screens

| Role | Bottom bar | Under "More" |
|---|---|---|
| Committee | Home, Accounts, Fees, Expenses | Notifications, repair requests, complaints |
| Owner | Home, Accounts, Fees, Repairs | Notifications, complaints |
| Tenant | Home, Accounts, Repairs, Complaints | Notifications |

Flats, members, documents, disputes and settings are managed on the website.

## Run it on an Android phone with Expo Go

You need Expo Go for SDK 58 on the phone, connected by USB with USB debugging on. Start the backend (port 5500), then run these in this folder:

```bash
npm install
adb reverse tcp:8081 tcp:8081
adb reverse tcp:5500 tcp:5500
npx expo start --localhost
```

Then press `a` to open the app on the phone. The `adb reverse` lines let the phone reach this computer over the cable; run them again after reconnecting it.

## Server address

The app calls `http://localhost:5500/api` unless `EXPO_PUBLIC_API_URL` is set (see `.env.example`). Members' own phones need the server hosted with HTTPS, and that address set before building the app.

## Installing without Expo Go

An APK or a store listing needs a native build, for example with `npx eas-cli build -p android`. That has not been set up.
