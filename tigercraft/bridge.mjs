// Private integration harness. Never mount on the public diagnostic or preview.
// A deployment needs an authenticated, expiring admission policy for each player.
import {connect} from 'node:net'
import {WebSocketServer,createWebSocketStream} from 'ws'

export function attachBridge(server, origin, admit) {
  const wss=new WebSocketServer({noServer:true,maxPayload:2**20,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head)=>{
    socket.on('error',()=>socket.destroy())
    if(req.method!=='GET'||req.url!=='/play?client_mcraft='||
       req.headers.origin!==origin||wss.clients.size>=24||admit(req)!==true){
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
      return
    }
    wss.handleUpgrade(req,socket,head,ws=>{
      const tcp=connect(25565,'127.0.0.1')
      const stream=createWebSocketStream(ws)
      const close=()=>{tcp.destroy();ws.terminate()}
      ws.on('error',close).on('close',()=>tcp.destroy())
      tcp.setTimeout(60000,close).setNoDelay(true)
      tcp.on('error',close).on('close',()=>ws.close())
      stream.on('error',close)
      ws.prependListener('message',(_,binary)=>{if(!binary)close()})
      stream.pipe(tcp).pipe(stream)
    })
  })
  return ()=>{for(const ws of wss.clients)ws.terminate();wss.close()}
}
