#!/bin/sh
# Use local account authentication while excluding inherited plugins, MCP servers and hooks.
set -eu
shift
exec "${WORKSHOP_CODEX_BIN:-codex}" exec --ignore-user-config --ignore-rules "$@"
