#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -d /Applications/Xcode.app ]; then
  echo "Falta Xcode completo. Instala Xcode 26 o posterior desde la App Store y ábrelo una vez."
  exit 1
fi
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Necesitas Node.js 22 o posterior con npm para preparar el proyecto."
  exit 1
fi
node -e 'if(Number(process.versions.node.split(".")[0])<22){console.error("Se requiere Node.js 22 o posterior");process.exit(1)}'
cd app
npm ci
npm test
npm run sync
open -a /Applications/Xcode.app ios/App/App.xcodeproj
echo "Proyecto abierto. En Signing & Capabilities selecciona tu Personal Team y ejecuta en tu iPhone."
