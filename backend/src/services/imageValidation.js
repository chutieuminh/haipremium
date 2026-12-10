import { inflateSync } from 'node:zlib';

const maxPixels=16000000;
const dimensions=(w,h)=>Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w*h<=maxPixels;
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;};

function png(bytes) {
  if(!bytes.subarray(0,8).equals(pngSignature))return false;
  let offset=8,w,h,depth,color,interlace,ended=false; const chunks=[];
  while(offset+12<=bytes.length){
    const size=bytes.readUInt32BE(offset); if(size>bytes.length-offset-12)return false;
    const type=bytes.toString('ascii',offset+4,offset+8),data=bytes.subarray(offset+8,offset+8+size);
    if(crc32(bytes.subarray(offset+4,offset+8+size))!==bytes.readUInt32BE(offset+8+size))return false;
    if(offset===8&&type!=='IHDR')return false;
    if(type==='IHDR'){if(w||size!==13)return false;w=data.readUInt32BE(0);h=data.readUInt32BE(4);depth=data[8];color=data[9];interlace=data[12];if(!dimensions(w,h)||data[10]!==0||data[11]!==0||interlace>1)return false;}
    if(type==='IDAT')chunks.push(data);
    offset+=size+12;
    if(type==='IEND'){if(size!==0)return false;ended=true;break;}
  }
  if(!ended||offset!==bytes.length||!chunks.length)return false;
  const channels={0:1,2:3,3:1,4:2,6:4}[color];
  if(!channels||!({0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]}[color]).includes(depth))return false;
  const passes=interlace?[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]:[[0,0,1,1]];
  let expected=0;const rows=[];
  for(const [x,y,dx,dy] of passes){const pw=Math.ceil((w-x)/dx),ph=Math.ceil((h-y)/dy);if(pw<=0||ph<=0)continue;const stride=1+Math.ceil(pw*channels*depth/8);rows.push([ph,stride]);expected+=ph*stride;}
  if(expected>128*1024*1024)return false;
  try{const raw=inflateSync(Buffer.concat(chunks),{maxOutputLength:expected+1});if(raw.length!==expected)return false;let at=0;for(const [count,stride] of rows)for(let y=0;y<count;y++,at+=stride)if(raw[at]>4)return false;return true;}catch{return false;}
}
function jpeg(bytes){
 if(bytes.length<20||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return false;
 let i=2,hasFrame=false,hasScan=false;
 while(i<bytes.length-2){
   if(bytes[i++]!==255)return false;while(bytes[i]===255)i++;const m=bytes[i++];
   if(m===217)break;
   if(m===0||m===216||i+2>bytes.length)return false;
   const len=bytes.readUInt16BE(i);if(len<2||i+len>bytes.length)return false;
   if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)){if(len<8||!dimensions(bytes.readUInt16BE(i+5),bytes.readUInt16BE(i+3)))return false;hasFrame=true;}
   i+=len;
   if(m===218){hasScan=true;while(i<bytes.length-2){if(bytes[i]!==255){i++;continue;}const start=i;while(bytes[i]===255)i++;if(bytes[i]===0||(bytes[i]>=208&&bytes[i]<=215)){i++;continue;}i=start;break;}}
 }
 return hasFrame&&hasScan;
}
function webp(bytes){
 if(bytes.length<20||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.readUInt32LE(4)+8!==bytes.length)return false;
 let i=12,hasImage=false;
 while(i+8<=bytes.length){const kind=bytes.toString('ascii',i,i+4),n=bytes.readUInt32LE(i+4);const start=i+8,end=start+n;if(end>bytes.length)return false;
  const d=bytes.subarray(start,end);
  if(kind==='VP8X'){if(n!==10||!dimensions(1+d.readUIntLE(4,3),1+d.readUIntLE(7,3)))return false;}
  if(kind==='VP8L'){if(n<5||d[0]!==0x2f)return false;const bits=d.readUInt32LE(1);if(!dimensions(1+(bits&0x3fff),1+((bits>>>14)&0x3fff)))return false;hasImage=true;}
  if(kind==='VP8 '){if(n<10||!d.subarray(3,6).equals(Buffer.from([0x9d,1,0x2a]))||!dimensions(d.readUInt16LE(6)&0x3fff,d.readUInt16LE(8)&0x3fff))return false;hasImage=true;}
  i=end+(n%2);
 }
 return hasImage&&i===bytes.length;
}
export function validateImageBuffer(bytes,mime){
 try {if(!Buffer.isBuffer(bytes)||bytes.length>5*1024*1024)return false;return mime==='image/png'?png(bytes):mime==='image/jpeg'?jpeg(bytes):mime==='image/webp'?webp(bytes):false;}catch{return false;}
}
