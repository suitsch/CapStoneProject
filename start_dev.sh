#!/usr/bin/env bash
set -e

# --- Root directory of this script ---
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "Root directory: $ROOT_DIR"

# --- Start Node server in a new Windows terminal ---
cmd.exe /c start "" cmd /k "cd /d \"$ROOT_DIR\" && node server.js"

# --- Start React + Vite in a new Windows terminal ---
cmd.exe /c start "" cmd /k "cd /d \"$ROOT_DIR\" && npm run dev"

# --- Start SBCL wrapper in the current terminal ---
cd "$ROOT_DIR"
sbcl --load wrapper.lisp
