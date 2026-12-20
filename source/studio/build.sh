set -e
cd /home/claude/studio
T=/home/claude/accord_world/test/node_modules/three
/home/claude/accord_world/test/node_modules/.bin/esbuild main.js --bundle --format=esm --minify --alias:three/addons=$T/examples/jsm --alias:three=$T --outfile=/tmp/studio.js --log-level=warning
python3 - <<'PY'
s=open('/home/claude/studio/shell.html').read(); js=open('/tmp/studio.js').read().replace('</script','<\\/script')
s=s.replace('<!--APP-->','<script type="module">\n'+js+'\n</script>')
open('/home/claude/studio/index.html','w').write(s); print(len(s)//1024,'KB')
PY
