#!/usr/bin/env bash
# Copies ekatva's Python client into nāda (nada/ekatva_app.py). nāda works
# without ekatva or Vayu, so it carries its own copy; refresh it with this,
# never by hand.  scripts/vendor-ekatva.sh [path to the ekatva repo]
set -euo pipefail
src=${1:-$HOME/personal/ekatva}/clients/python/ekatva_app.py
dst=$(cd "$(dirname "$0")/.." && pwd)/nada/ekatva_app.py
{ echo "# Vendored from ekatva (clients/python/ekatva_app.py) by scripts/vendor-ekatva.sh: don't edit here."
  cat "$src"; } > "$dst"
echo "$dst"
