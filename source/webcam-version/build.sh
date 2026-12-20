set -e
cd /home/claude/stu_vr
T=/home/claude/accord_world/test/node_modules/three
/home/claude/accord_world/test/node_modules/.bin/esbuild app.js --bundle --format=esm --minify --alias:three/addons=$T/examples/jsm --alias:three=$T --outfile=/tmp/stu.js --log-level=warning
python3 - <<'EOF'
import base64
s=open('/home/claude/stu_vr/shell.html').read(); js=open('/tmp/stu.js').read().replace('</script','<\\/script')
W='/home/claude/stu_vr/node_modules/@mediapipe/tasks-vision/wasm/'
b=lambda p: base64.b64encode(open(p,'rb').read()).decode()
mp=('<script type="text/plain" id="mpjs">'+b(W+'vision_wasm_internal.js')+'</script>\n'
    '<script type="text/plain" id="mpwasm">'+b(W+'vision_wasm_internal.wasm')+'</script>\n'
    '<script type="text/plain" id="mpmodel">'+b('/mnt/user-data/uploads/Downloads/HandSynth-3D/HandSynth-3D/app/models/hand_landmarker.task')+'</script>\n')
s=s.replace('<!--APP-->',mp+'<script type="module">\n'+js+'\n</script>')
open('/home/claude/stu_vr/index.html','w').write(s); print(len(s)//1024//1024,'MB')
EOF
