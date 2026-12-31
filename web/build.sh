#!/bin/sh
# Rebuilds everything generated in web/ from the Go sources. Needs Go; run it after any change to
# internal/sim or internal/gamedata, or the server will refuse the page ("old edition").
set -eu
cd "$(dirname "$0")/.."
GOOS=js GOARCH=wasm go build -buildvcs=false -trimpath -ldflags="-s -w" -o web/sim.wasm ./cmd/wasm
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" web/wasm_exec.js
chmod u+w web/wasm_exec.js
# A smaller copy for the server to hand out: a quarter less than with gzip.
rm -f web/sim.wasm.br
if command -v node >/dev/null; then
  node -e 'const { brotliCompressSync: pack } = require("zlib"), fs = require("fs"); fs.writeFileSync("web/sim.wasm.br", pack(fs.readFileSync("web/sim.wasm")))'
fi
cp internal/gamedata/data/*.json web/data/
go run ./cmd/webtools
mkdir -p web/.build
go build -buildvcs=false -o web/.build/server ./cmd/server
# Ready-made servers for play.mjs, named after Node's process.platform and process.arch.
mkdir -p web/bin
for target in windows/amd64/win32-x64.exe darwin/arm64/darwin-arm64 darwin/amd64/darwin-x64 linux/amd64/linux-x64 linux/arm64/linux-arm64; do
  os=${target%%/*}; rest=${target#*/}
  CGO_ENABLED=0 GOOS=$os GOARCH=${rest%%/*} go build -buildvcs=false -trimpath -ldflags="-s -w" -o "web/bin/server-${rest#*/}" ./cmd/server
done
echo "built web/sim.wasm, web/wasm_exec.js, web/data, web/test/fixtures web/bin and web/.build/server"
