export async function walletImage(file,maxWidth,maxHeight,limit){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('image');
 const bitmap=await createImageBitmap(file);
 try{
  if(bitmap.width*bitmap.height>24000000)throw Error('image');
  const canvas=document.createElement('canvas'),factor=Math.min(1,maxWidth/bitmap.width,maxHeight/bitmap.height);
  canvas.width=Math.max(1,Math.round(bitmap.width*factor));canvas.height=Math.max(1,Math.round(bitmap.height*factor));
  const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [.86,.72,.58,.44,.3]){
   const value=canvas.toDataURL('image/webp',quality);
   if(value.startsWith('data:image/webp;base64,')&&value.length<=limit)return value;
  }
  throw Error('image');
 }finally{bitmap.close()}
}
