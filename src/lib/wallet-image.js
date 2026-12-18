async function decodeImage(file){
 if(typeof createImageBitmap==='function'){
  try{
   const bmp=await createImageBitmap(file);
   return {src:bmp,width:bmp.width,height:bmp.height,close:()=>bmp.close()};
  }catch{}
 }
 const dataUrl=await new Promise((resolve,reject)=>{
  const fr=new FileReader();
  fr.onload=()=>resolve(String(fr.result||''));
  fr.onerror=()=>reject(Error('image_read'));
  fr.readAsDataURL(file);
 });
 const img=await new Promise((resolve,reject)=>{
  const el=new Image();
  el.onload=()=>resolve(el);
  el.onerror=()=>reject(Error('image_decode'));
  el.src=dataUrl;
 });
 return {src:img,width:img.naturalWidth||img.width,height:img.naturalHeight||img.height,close:()=>{}};
}

export async function walletImage(file,maxWidth,maxHeight,limit,opts={}){
 if(!file||file.size>25*1024*1024||(file.type&&!file.type.startsWith('image/')))throw Error('image_type');
 const decoded=await decodeImage(file);
 try{
  const {src,width,height}=decoded;
  if(!width||!height||width*height>64000000)throw Error('image_dims');
  const canvas=document.createElement('canvas');
  let sx=0,sy=0,sw=width,sh=height;
  if(opts.square){
   const side=Math.min(width,height);
   sx=Math.round((width-side)/2);
   sy=Math.round((height-side)/2);
   sw=side;sh=side;
   const target=Math.max(1,Math.min(maxWidth,maxHeight,side));
   canvas.width=target;canvas.height=target;
  }else{
   const factor=Math.min(1,maxWidth/width,maxHeight/height);
   canvas.width=Math.max(1,Math.round(width*factor));
   canvas.height=Math.max(1,Math.round(height*factor));
  }
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#ffffff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(src,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
  const preferJpeg=opts.format==='jpeg';
  const formats=preferJpeg?['image/jpeg','image/webp']:['image/webp'];
  for(const mime of formats){
   for(const quality of [.84,.74,.62,.5,.38,.28]){
    const value=canvas.toDataURL(mime,quality);
    if(value.startsWith('data:'+mime+';base64,')&&value.length<=limit)return value;
   }
  }
  if(preferJpeg){
   const png=canvas.toDataURL('image/png');
   if(png.startsWith('data:image/png;base64,')&&png.length<=limit)return png;
  }
  throw Error('image_encode');
 }finally{decoded.close()}
}
