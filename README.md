# InningsPro — Cricket Scoring & Management Mobile App

A production-quality, offline-first Cricket Scoring & Management mobile application built with **React Native (Expo SDK 58)**, **TypeScript**, **Expo Router**, **Supabase**, **Expo SQLite**, **Zustand**, **React Native SVG**, and **Victory Native**.

## Project Structure

```text
src/
├── app/            # Expo Router file-based screens & navigators
├── components/     # Reusable UI components
├── engine/         # Pure cricket scoring, stats & NRR engines
├── offline/        # Expo SQLite schema & idempotent sync queue
├── services/       # Supabase client & domain API services
├── store/          # Zustand state management
├── theme/          # Light & dark design tokens
├── types/          # TypeScript domain & database models
├── utils/          # Formatters & shared utilities
├── validation/     # Zod schemas
└── __tests__/      # Vitest unit & integration tests
supabase/
└── migrations/     # Ordered PostgreSQL migrations & RLS policies
```

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your Supabase project credentials:
```bash
cp .env.example .env
```
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

> Never place `service_role` keys in `.env` or mobile client code.

### 3. Configure Supabase Database
Open your **Supabase Dashboard -> SQL Editor** and run the migration files in exact order:
1. `supabase/migrations/0001_core_tables.sql`
2. `supabase/migrations/0002_scoring_and_stats_functions.sql`
3. `supabase/migrations/0003_rls_policies.sql`
4. `supabase/migrations/0004_realtime_and_storage.sql`
5. `supabase/migrations/0005_account_deletion_rpc.sql`

### 4. Run Checks & Start App
```bash
npm run typecheck
npm test
npx expo start
```

### 5. Build Android APK (EAS)
```bash
npx eas-cli@latest build --platform android --profile preview
```
