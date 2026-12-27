#!/usr/bin/env bash
# Publish a JS-only over-the-air update to installed apps of the CURRENT app.json version (runtimeVersion policy =
# appVersion), from this machine, using your local `eas login`. Use it when GitHub's EXPO_TOKEN secret is not set.
# Native changes (icon, permissions, native modules, version bump) need a new APK release instead.
set -euo pipefail
cd "$(dirname "$0")/../apps/mobile"
source ~/.nvm/nvm.sh >/dev/null 2>&1 && nvm use 22 >/dev/null 2>&1 || true
export EXPO_PUBLIC_SUPABASE_URL="${EXPO_PUBLIC_SUPABASE_URL:-https://hwkpcpuuousphqzsxjdg.supabase.co}"
export EXPO_PUBLIC_SUPABASE_ANON_KEY="${EXPO_PUBLIC_SUPABASE_ANON_KEY:-sb_publishable_juSRATurjLbP3VHwSo1CKA_g34D5bh1}"
npx eas-cli update --branch preview --message "${1:-manual update}" --environment preview --non-interactive
