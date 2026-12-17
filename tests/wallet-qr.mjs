import assert from 'node:assert/strict';
import qrcode from '../src/vendor/qrcode.js';
import jsQR from '../src/vendor/jsQR.js';
import {qrRecipient,isBanglaQR} from '../src/lib/wallet-qr.js';
const id='7a1d4989-4da8-4d0c-9ab5-9e3c47878699',payload='globalpay:wallet:v1:'+id;
const qr=qrcode(0,'M');qr.addData(payload);qr.make();
const scale=6,quiet=4,n=qr.getModuleCount(),size=(n+quiet*2)*scale,pixels=new Uint8ClampedArray(size*size*4).fill(255);
for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))for(let j=0;j<scale;j++)for(let i=0;i<scale;i++){const at=(((y+quiet)*scale+j)*size+(x+quiet)*scale+i)*4;pixels[at]=pixels[at+1]=pixels[at+2]=0}
assert.equal(jsQR(pixels,size,size).data,payload);assert.equal(qrRecipient(payload),id);
for(const invalid of ['https://evil.example/'+id,'globalpay:wallet:v2:'+id,id+'?amt=100','bkash:'+id,'',null])assert.equal(qrRecipient(invalid),null);
console.log('Offline QR generation, decode and strict payload validation passed');

// Synthetic merchant-shaped envelope: recognition must never treat this as a wallet UUID.
const base='00020126100006TESTID53030505802BD5904TEST6005DHAKA6304';
let crc=0xffff;
for(const b of new TextEncoder().encode(base)){crc^=b<<8;for(let i=0;i<8;i++)crc=((crc<<1)^((crc&0x8000)?0x1021:0))&0xffff}
const merchant=base+crc.toString(16).toUpperCase().padStart(4,'0');
assert.equal(isBanglaQR(merchant),true);assert.equal(qrRecipient(merchant),null);
assert.equal(isBanglaQR(merchant.slice(0,-1)+(merchant.endsWith('0')?'1':'0')),false);
assert.equal(isBanglaQR(payload),false);
console.log('Bangla QR envelope detection and rejection from internal transfers passed');
