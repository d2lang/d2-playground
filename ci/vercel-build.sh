#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

node --test ci/*.test.mjs

# Use the same esbuild version as the development server in go.mod.
esbuild() {
  npx --yes --package=esbuild@0.28.2 -- esbuild "$@"
}

rm -rf dist
mkdir -p dist/build dist/js

esbuild src/js/main.js --bundle --minify --define:ENV='"PRODUCTION"' \
  --loader:.js=jsx --loader:.ttf=base64 --external:/build/d2-fallback.js \
  --external:node:fs --external:node:path \
  --outfile=dist/build/out.js
esbuild src/js/editor.worker.js --bundle --minify --outfile=dist/build/editor.worker.js
esbuild src/css/main.css --bundle --minify --loader:.svg=base64 \
  --loader:.ttf=base64 --outfile=dist/build/style.css

# The browser downloads the pinned fallback only if the nightly fails to load.
cp src/js/node_modules/@d2lang/d2/dist/browser/index.js dist/build/d2-fallback.js
cp src/index.html dist/index.html
cp src/assets/favicon.ico dist/favicon.ico
cp -R src/assets src/fonts dist/
cp -R src/js/vendor src/js/snippets dist/js/

for js in dist/js/vendor/*.js dist/js/snippets/*.js; do
  esbuild "$js" --minify --outfile="$js" --allow-overwrite
done
