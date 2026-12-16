const {test}=require('node:test'), assert=require('node:assert/strict');
const G=require('../ocr-grid.js');
const box=(x,y,text,w=23,h=9)=>({text,bbox:{x0:x,x1:x+w,y0:y,y1:y+h}});
test('slowly varying shadow is lifted while dark ink stays dark',()=>{
 const w=160,h=80,a=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=x<80?114:244;
 for(let y=34;y<40;y++)for(let x=18;x<42;x++)a[y*w+x]=35;
 const b=G.normalize(a,w,h);
 assert.ok(b[25*w+32]>215);assert.ok(b[37*w+27]<115);
});
test('estimates bounded positive tilt but does not rotate flat or blank samples',()=>{
 const w=180,h=130,a=new Uint8Array(w*h).fill(255);
 for(let i=25;i<90;i+=17)for(let x=8;x<w-8;x++) a[(i+Math.round(x*Math.tan(5*Math.PI/180)))*w+x]=0;
 assert.ok(Math.abs(G.skew(a,w,h)-5)<=1);
 assert.equal(G.skew(new Uint8Array(w*h).fill(255),w,h),0);
});
test('detects ruled grid, preserves missing cells and right-to-left column order',()=>{
 const w=180,h=100,a=new Uint8Array(w*h).fill(255);
 for(const y of [10,38,66,94])a.fill(0,y*w+8,y*w+173);
 for(const x of [8,62,118,172])for(let y=10;y<=94;y++)a[y*w+x]=0;
 const grid=G.detectGrid(a,w,h);
 assert.deepEqual(grid,{xs:[8,62,118,172],ys:[10,38,66,94]});
 assert.deepEqual(G.rowsFromGrid([box(135,18,'الصنف'),box(78,18,'كمية'),box(20,18,'السعر'),box(135,47,'دفتر'),box(20,47,'١٠'),box(135,75,'قلم'),box(78,75,'٢')],grid),[['الصنف','كمية','السعر'],['دفتر','','١٠'],['قلم','٢','']]);
});
test('rejects uncertain geometry and retains word order and raw identifiers',()=>{
 const grid={xs:[0,60,120],ys:[0,30,60]};
 assert.equal(G.rowsFromGrid([box(49,8,'across',35),box(80,38,'item')],grid),null);
 assert.deepEqual(G.rowsFromGrid([box(5,8,'0012',11),box(20,8,'USD',10),box(72,8,'unit'),box(12,38,'3'),box(75,38,'A')],grid),[['0012 USD','unit'],['3','A']]);
 assert.equal(G.detectGrid(new Uint8Array(100*100).fill(255),100,100),null);
});
test('masks grid rules only inside the detected table without changing the input raster',()=>{
 const w=90,h=65,a=new Uint8Array(w*h).fill(255);
 const grid={xs:[7,44,83],ys:[8,31,58]};
 for(const y of grid.ys)a.fill(0,y*w+7,y*w+84);
 for(const x of grid.xs)for(let y=8;y<=58;y++)a[y*w+x]=0;
 a[4*w+44]=0;a[21*w+24]=0;
 const b=G.eraseRules(a,w,h,grid);
 assert.equal(b[31*w+17],255);assert.equal(b[22*w+44],255);
 assert.equal(b[4*w+44],0);assert.equal(b[21*w+24],0);assert.equal(a[31*w+17],0);
});
