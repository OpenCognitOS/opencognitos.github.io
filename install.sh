#!/bin/sh
# OpenCognit, one address for both:
#   curl -fsSL https://opencognit.com/install.sh | sh
# macOS: the app (https://opencognit.com/mac.sh) or the CLI (https://opencognit.com/cli.sh), it asks which.
# Linux: the CLI. The app for Linux and Windows is on https://opencognit.com.
set -eu

BASE="${OPENCOGNIT_INSTALL_BASE:-https://opencognit.com}"
what=cli
# "| bash" is how the app itself installs the CLI
if [ "$(uname -s)" = "Darwin" ] && [ "${0##*/}" != "bash" ]; then
  what=mac
  if (: </dev/tty) 2>/dev/null; then
    printf '\n  1  OpenCognit, the app\n  2  OpenCognit CLI, the agent for the terminal\n\n  What do you want to install? [1] ' >/dev/tty
    read -r answer </dev/tty || answer=1
    [ "$answer" = "2" ] && what=cli
  fi
fi

script=$(curl -fsSL "$BASE/$what.sh") || { echo "Could not reach $BASE." >&2; exit 1; }
exec sh -c "$script"
