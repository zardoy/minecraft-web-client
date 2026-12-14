// Browsers set Sec-Fetch-Site before a forwarding proxy can rewrite Origin.
// Reject explicit cross-site and sibling-origin requests even with a valid cookie.
export function sameBrowserOrigin(headers,expected){
  const site=headers['sec-fetch-site']
  if(site && site!=='same-origin')return false
  if(headers.origin===expected)return true
  if(site!=='same-origin')return false
  return !headers.origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:8080)?$/.test(headers.origin)
}
