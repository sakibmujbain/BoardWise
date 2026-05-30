#!/bin/sh
# HF Spaces requires an HTTP server on port 7860
node -e "
const http = require('http');
http.createServer((req, res) => {
  res.writeHead(200, {'Content-Type': 'application/json'});
  res.end(JSON.stringify({status:'ok',service:'boardwise-worker'}));
}).listen(7860, () => console.log('[health] Listening on :7860'));
" &

exec apps/worker/node_modules/.bin/tsx apps/worker/src/index.ts
