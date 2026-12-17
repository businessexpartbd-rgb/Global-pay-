import {env} from 'cloudflare:workers';
// Only published promotional images, never customer profile or payment data.
export async function GET({params,url}){
 const slot=Number(params.slot),version=url.searchParams.get('v');
 if(env.GP_WALLET_MODE!=='manual'||!Number.isInteger(slot)||slot<1||slot>10)return new Response(null,{status:404});
 try{
  const row=await env.DB.prepare('SELECT image,updated FROM gp_wallet_banners WHERE slot=?').bind(slot).first();
  if(!row||String(row.updated)!==version||!row.image.startsWith('data:image/webp;base64,'))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  const bytes=Uint8Array.from(atob(row.image.slice(23)),c=>c.charCodeAt(0));
  return new Response(bytes,{headers:{'Content-Type':'image/webp','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
 }catch{return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})}
}
