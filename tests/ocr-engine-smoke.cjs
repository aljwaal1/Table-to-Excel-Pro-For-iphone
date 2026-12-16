/* Optional real-engine fixture, separate from fast model-free tests. */
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {execFileSync}=require('node:child_process');
const G=require('../ocr-grid.js');
const pkg=process.env.TESSERACT_DIR,langPath=process.env.TESSDATA_DIR;
if(!pkg||!langPath)throw Error('Set TESSERACT_DIR and TESSDATA_DIR; see README.');
const {createWorker}=require(pkg);
const w=900,h=430;
const fixture=`
from PIL import Image,ImageDraw,ImageFont
import sys
im=Image.new('L',(900,430),255)
d=ImageDraw.Draw(im);xs=[45,305,585,855];ys=[35,155,275,395]
for x in xs:d.line((x,35,x,395),fill=0,width=3)
for y in ys:d.line((45,y,855,y),fill=0,width=3)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',42)
for i,row in enumerate([['السعر','الكمية','الصنف'],['150','','دفتر'],['75','2','قلم']]):
 for j,t in enumerate(row):d.text((xs[j+1]-17,ys[i]+30),t,fill=0,font=font,anchor='rt')
sys.stdout.buffer.write(im.tobytes())
`;
(async()=>{
 const dir=mkdtempSync(join(tmpdir(),'ocr-fixture-'));let worker;
 try{
  const gray=G.normalize(execFileSync('python',['-c',fixture]),w,h);
  const grid=G.detectGrid(gray,w,h);assert.ok(grid);
  const image=join(dir,'clean.png');
  execFileSync('python',['-c','from PIL import Image; import sys; Image.frombytes("L",(900,430),sys.stdin.buffer.read()).save(sys.argv[1])',image],{input:Buffer.from(G.eraseRules(gray,w,h,grid))});
  worker=await createWorker('ara+eng',1,{langPath,gzip:false,cacheMethod:'none'});
  await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
  const {data}=await worker.recognize(image,{}, {text:true,blocks:true});
  const words=data.words??data.blocks.flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)));
  assert.deepEqual(G.rowsFromGrid(words,grid),[['الصنف','الكمية','السعر'],['دفتر','','150'],['قلم','2','75']]);
  console.log('Tesseract.js: recognized Arabic headers, RTL cell order, and missing quantity.');
 }finally{if(worker)await worker.terminate();rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
