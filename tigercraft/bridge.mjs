import {sameBrowserOrigin} from './origin.mjs'
import {loginGuard} from './login.mjs'
import {connect} from 'node:net'
import {WebSocketServer,createWebSocketStream} from 'ws'

export function attachBridge(server, origin, admit) {
  const wss=new WebSocketServer({noServer:true,maxPayload:2**20,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head)=>{
    socket.on('error',()=>socket.destroy())
    const seat=admit(req)
    if(req.method!=='GET'||req.url!=='/play?client_mcraft='||
       !sameBrowserOrigin(req.headers,origin)||wss.clients.size>=24||!seat || seat.socket){
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
      return
    }
    wss.handleUpgrade(req,socket,head,ws=>{
      if(seat!==true){
        seat.socket=ws
        ws.once('close',()=>{seat.socket=null;seat.last=Date.now()})
      }
      const tcp=connect(25565,'127.0.0.1')
      const stream=createWebSocketStream(ws)
      const close=()=>{tcp.destroy();ws.terminate()}
      ws.on('error',close).on('close',()=>tcp.destroy())
      tcp.setTimeout(60000,close).setNoDelay(true)
      tcp.on('error',close).on('close',()=>ws.close())
      stream.on('error',close)
      ws.prependListener('message',(_,binary)=>{if(!binary)close()})
      if(seat===true)stream.pipe(tcp) // status test harness only
      else stream.pipe(loginGuard(seat.username).on('error',close)).pipe(tcp)
      tcp.pipe(stream)
    })
  })
  return ()=>{for(const ws of wss.clients)ws.terminate();wss.close()}
}
