const httpStatus=document.getElementById('http')
const wsStatus=document.getElementById('ws')
let run=0
let activeSocket
async function check(){
  const attempt=++run
  activeSocket?.close()
  httpStatus.textContent='Checking HTTP…'
  wsStatus.textContent='Checking WebSocket…'
  try{
    const r=await fetch('/healthz',{cache:'no-store',signal:AbortSignal.timeout(5000)})
    const status=await r.json()
    if(attempt!==run)return
    if(!r.ok||status.host!=='ready'||status.gameReady!==false)throw Error('Unexpected health response')
    document.getElementById('paper').textContent=status.paper==='responding'
      ? 'Paper answered on protocol 774 with 20 slots. Check the console for plugin readiness.'
      : status.paper ? 'Waiting for Paper. Retry after the console says Done.' : 'Diagnostic mode. Start --lab to check Paper.'
    httpStatus.textContent='HTTP: PASS — host reachable.'
  }catch(e){if(attempt===run)httpStatus.textContent='HTTP: FAIL — '+e.message}
  if(attempt!==run)return
  const scheme=location.protocol==='https:'?'wss:':'ws:'
  const socket=new WebSocket(scheme+'//'+location.host+'/ws-probe')
  activeSocket=socket
  let passed=false
  const timeout=setTimeout(()=>{if(attempt===run&&!passed)wsStatus.textContent='WebSocket: FAIL — timed out.';socket.close()},5000)
  socket.onmessage=(e)=>{if(attempt===run&&e.data==='tigercraft-ws-ok'){passed=true;clearTimeout(timeout);wsStatus.textContent='WebSocket: PASS — same-origin tunnel reachable.'}}
  socket.onclose=()=>{clearTimeout(timeout);if(attempt===run&&!passed)wsStatus.textContent='WebSocket: FAIL — connection closed before probe.'}
  socket.onerror=()=>{if(attempt===run&&!passed)wsStatus.textContent='WebSocket: FAIL — school network or port forwarding may block WebSockets.'}
}
document.getElementById('retry').addEventListener('click',check)
check()
