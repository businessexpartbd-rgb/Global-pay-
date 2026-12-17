import assert from 'node:assert/strict';
import qrcode from '../src/vendor/qrcode.js';
import jsQR from '../src/vendor/jsQR.js';
import {qrRecipient} from '../src/lib/wallet-qr.js';
const id='7a1d4989-4da8-4d0c-9ab5-9e3c47878699',payload='globalpay:wallet:v1:'+id;
const qr=qrcode(0,'M');qr.addData(payload);qr.make();
const scale=6,quiet=4,n=qr.getModuleCount(),size=(n+quiet*2)*scale,pixels=new Uint8ClampedArray(size*size*4).fill(255);
for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))for(let j=0;j<scale;j++)for(let i=0;i<scale;i++){const at=(((y+quiet)*scale+j)*size+(x+quiet)*scale+i)*4;pixels[at]=pixels[at+1]=pixels[at+2]=0}
assert.equal(jsQR(pixels,size,size).data,payload);assert.equal(qrRecipient(payload),id);
for(const invalid of ['https://evil.example/'+id,'globalpay:wallet:v2:'+id,id+'?amt=100','bkash:'+id,'',null])assert.equal(qrRecipient(invalid),null);
console.log('Offline QR generation, decode and strict payload validation passed');
