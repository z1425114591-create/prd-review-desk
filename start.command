#!/bin/bash
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p desktop/验证/编译缓存
bundle="desktop/飞书阅读器.app/Contents"
mkdir -p "$bundle/Resources" "$bundle/MacOS"
cp desktop/Info.plist "$bundle/Info.plist"
cp desktop/read-doc.js "$bundle/Resources/read-doc.js"
if [[ ! -x "$bundle/MacOS/GateReader" || desktop/Reader.swift -nt "$bundle/MacOS/GateReader" ]]; then
  echo "正在编译本机飞书阅读器…"
  /usr/bin/swiftc -swift-version 6 -module-cache-path desktop/验证/编译缓存 desktop/Reader.swift -o "$bundle/MacOS/GateReader"
fi
exec /usr/bin/python3 -B desktop/server.py --open

