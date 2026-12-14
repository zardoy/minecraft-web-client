import {randomBytes} from 'node:crypto'

// Only the same-origin HTTP client with the guest cookie can request a ticket.
// The forwarding proxy need not preserve cookies or Origin on the upgrade.
export function issueTicket(guest,now=Date.now()){
  guest.ticket=randomBytes(32).toString('hex')
  guest.expires=now+30000
  return guest.ticket
}
export function claimTicket(guests,value,now=Date.now()){
  if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))return
  const guest=guests.find(g=>g.ticket===value)
  if(!guest||guest.socket||guest.expires<=now)return
  delete guest.ticket
  return guest
}
