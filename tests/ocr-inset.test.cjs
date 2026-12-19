'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../ocr-grid.js');

const W=640,H=480,XS=[170,263,355,446],YS=[142,194,238,289];
const raster=()=>new Uint8Array(W*H).fill(255);
function tableImage({broken=false}={}){
  const pixels=raster();
  for(const y of YS)for(let x=XS[0];x<=XS.at(-1);x++){
    if(!broken || (x>=252 && x<=271) || (x>=346 && x<=364) || x%31<25) pixels[y*W+x]=0;
  }
  for(const x of XS)for(let y=YS[0];y<=YS.at(-1);y++){
    if(!broken || (y>=186 && y<=203) || (y>=230 && y<=245) || y%29<23) pixels[y*W+x]=0;
  }
  return pixels;
}
const box=(x,y,text)=>({text,bbox:{x0:x,x1:x+35,y0:y,y1:y+11}});
for (const broken of [false,true]) test('Recovers an inset RTL table with '+(broken?'interrupted':'solid')+' rules',()=>{
  const pixels=tableImage({broken});
  const grid=G.detectGrid(pixels,W,H);
  assert.deepEqual(grid,{xs:XS,ys:YS});
  assert.deepEqual(G.rowsFromGrid([
    box(379,155,'الصنف'),box(289,155,'الرمز'),box(192,155,'الكمية'),
    box(379,210,'دفتر'),box(192,210,'٧'),box(379,253,'قلم'),box(289,253,'0012'),box(192,253,'٢')
  ],grid),[['الصنف','الرمز','الكمية'],['دفتر','','٧'],['قلم','0012','٢']]);
});
test('Rejects strong horizontal and vertical projections that do not make a grid',()=>{
  const p=raster();
  for(const y of [140,185,230,275])p.fill(0,y*W+320,y*W+609);
  for(const x of [110,164,217,270])for(let y=120;y<390;y++)p[y*W+x]=0;
  assert.equal(G.detectGrid(p,W,H),null);
});
