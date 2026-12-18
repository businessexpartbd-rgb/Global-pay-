const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function qrRecipient(value){
 if(typeof value!=='string')return null;
 const prefix='globalpay:wallet:v1:',s=value.trim();
 const id=s.startsWith(prefix)?s.slice(prefix.length):s;
 return UUID.test(id)?id:null;
}
// Recognize the EMV merchant-presented envelope and BD country code.
 // A valid checksum is only a format check, never proof of merchant or settlement.
export function isBanglaQR(value){
 if(typeof value!=='string'||value.length>2048)return false;
 const data=new TextEncoder().encode(value.trim());if(data.length>2048)return false;
 const fields=new Map();let offset=0,crc=-1;
 const decoder=new TextDecoder('utf-8',{fatal:true});
 try{
  while(offset<data.length){
   if(offset+4>data.length)return false;
   const key=decoder.decode(data.subarray(offset,offset+2)),len=decoder.decode(data.subarray(offset+2,offset+4));
   if(!/^\d{2}$/.test(key)||!/^\d{2}$/.test(len)||fields.has(key))return false;
   const end=offset+4+Number(len);if(end>data.length)return false;
   fields.set(key,decoder.decode(data.subarray(offset+4,end)));
   if(key==='63'){if(len!=='04'||end!==data.length)return false;crc=offset+4;}
   offset=end;
  }
 }catch{return false}
 if(crc<0||fields.get('00')!=='01'||fields.get('58')!=='BD'||fields.get('53')!=='050'||!fields.get('59')||!fields.get('60')||![...fields.keys()].some(k=>Number(k)>=26&&Number(k)<=51)||!/^([0-9A-F]{4})$/.test(fields.get('63')))return false;
 let check=0xffff;
 for(let i=0;i<crc;i++){check^=data[i]<<8;for(let b=0;b<8;b++)check=((check<<1)^((check&0x8000)?0x1021:0))&0xffff;}
 return check===parseInt(fields.get('63'),16);
}
export async function drawWalletQR(canvas,id){
 if(!UUID.test(id))throw Error('invalid wallet');
 const {default:qrcode}=await import('../vendor/qrcode.js');
 const qr=qrcode(0,'M');qr.addData('globalpay:wallet:v1:'+id);qr.make();
 const n=qr.getModuleCount(),scale=6,quiet=4;canvas.width=canvas.height=(n+quiet*2)*scale;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+quiet)*scale,(y+quiet)*scale,scale,scale);
}
let decoder;
async function decode(canvas){
 if(!decoder)decoder=(await import('../vendor/jsQR.js')).default;
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),im=ctx.getImageData(0,0,canvas.width,canvas.height);
 return decoder(im.data,im.width,im.height,{inversionAttempts:'attemptBoth'})?.data||null;
}
export async function decodeWalletFile(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('invalid image');
 const bmp=await createImageBitmap(file);
 try{
  if(bmp.width*bmp.height>24000000)throw Error('image too large');
  const canvas=document.createElement('canvas'),factor=Math.min(1,1200/Math.max(bmp.width,bmp.height));
  canvas.width=Math.max(1,Math.round(bmp.width*factor));canvas.height=Math.max(1,Math.round(bmp.height*factor));canvas.getContext('2d',{willReadFrequently:true}).drawImage(bmp,0,0,canvas.width,canvas.height);
  return await decode(canvas);
 }finally{bmp.close()}
}
export function createWalletScanner(video,onResult,onError){
 let stream=null,timer=0,generation=0;
 function stop(){generation++;clearTimeout(timer);if(stream)for(const t of stream.getTracks())t.stop();stream=null;video.srcObject=null;video.hidden=true}
 async function start(){
  stop();const mine=generation;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('camera unavailable');
   const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
   if(mine!==generation){acquired.getTracks().forEach(t=>t.stop());return}
   stream=acquired;video.srcObject=stream;video.hidden=false;await video.play();
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   async function tick(){
    if(mine!==generation)return;
    try{
     if(video.videoWidth&&video.videoHeight){const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);ctx.drawImage(video,0,0,canvas.width,canvas.height);
      const raw=await decode(canvas);if(mine!==generation)return;
      if(raw){stop();onResult(raw);return}
     }
    }catch{if(mine===generation){stop();onError()}return}
    if(mine===generation)timer=setTimeout(tick,90);
   }
   void tick();
  }catch{if(mine===generation){stop();onError()}}
 }
 return {start,stop};
}
