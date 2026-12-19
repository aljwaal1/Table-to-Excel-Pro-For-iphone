/* Local, bounded image geometry. No external services or persistence. */
((root,factory)=>{
  const core=factory();
  if(typeof module==='object'&&module.exports)module.exports=core;
  else root.OcrGrid=core;
})(globalThis,()=>{
  const rad=Math.PI/180;
  function valid(p,w,h){
    return Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w*h<=4_000_000&&p?.length===w*h;
  }
  function normalize(gray,w,h){
    if(!valid(gray,w,h))throw new RangeError('Invalid OCR raster');
    const cols=Math.max(1,Math.ceil(w/48)), rows=Math.max(1,Math.ceil(h/48));
    const background=new Float32Array(cols*rows);
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      const hist=new Uint32Array(32);let count=0;
      const x0=Math.floor(c*w/cols),x1=Math.floor((c+1)*w/cols);
      const y0=Math.floor(r*h/rows),y1=Math.floor((r+1)*h/rows);
      for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2){hist[gray[y*w+x]>>3]++;count++}
      let bright=31,hits=0;
      for(;bright>0;bright--){hits+=hist[bright];if(hits>=count*.24)break}
      background[r*cols+c]=Math.max(78,bright*8+7);
    }
    const sample=(n,nmax,parts)=>{
      const u=Math.max(0,Math.min(parts-1,(n+.5)*parts/nmax-.5)), a=Math.floor(u);
      return [a,Math.min(a+1,parts-1),u-a];
    };
    const xs=Array.from({length:w},(_,x)=>sample(x,w,cols)),ys=Array.from({length:h},(_,y)=>sample(y,h,rows));
    const out=new Uint8ClampedArray(gray.length);
    for(let y=0;y<h;y++){
      const [a,b,fy]=ys[y], row0=a*cols,row1=b*cols;
      for(let x=0;x<w;x++){
        const [i,j,fx]=xs[x];
        const top=background[row0+i]*(1-fx)+background[row0+j]*fx;
        const bottom=background[row1+i]*(1-fx)+background[row1+j]*fx;
        const paper=top*(1-fy)+bottom*fy;
        const ratio=Math.min(1,gray[y*w+x]/paper);
        out[y*w+x]=Math.max(0,(ratio-.16)*310);
      }
    }
    return out;
  }
  function skew(gray,w,h){
    if(!valid(gray,w,h))return 0;
    const step=Math.max(1,Math.ceil(Math.max(w,h)/390)), points=[];
    for(let y=step;y<h-step;y+=step)for(let x=step;x<w-step;x+=step){
      if(gray[y*w+x]<105)points.push([x/step,y/step]);
    }
    if(points.length<55||points.length>(w*h/(step*step))*.35)return 0;
    const offset=Math.ceil(w/step*.16)+3, bins=new Uint32Array(Math.ceil(h/step)+2*offset);
    const score=deg=>{
      bins.fill(0);const slope=Math.tan(deg*rad);
      for(const [x,y] of points)bins[Math.round(y-x*slope)+offset]++;
      let energy=0;for(const v of bins)energy+=v*v;return energy;
    };
    const zero=score(0);let best=0,value=zero;
    for(let d=-8;d<=8;d+=.5){if(d===0)continue;const q=score(d);if(q>value){best=d;value=q}}
    return Math.abs(best)>=1 && Math.abs(best)<8 && value>zero*1.12 ? best:0;
  }
  function detectGrid(gray,w,h){
    if(!valid(gray,w,h)||w<60||h<40)return null;
    const vx=new Uint32Array(w),hy=new Uint32Array(h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(gray[y*w+x]<95){vx[x]++;hy[y]++}
    const peaks=(bins,min)=>{
      const lines=[];
      for(let i=0;i<bins.length;i++){
        if(bins[i]<min)continue;
        const start=i;while(i+1<bins.length&&bins[i+1]>=min)i++;
        if(i-start<=Math.max(5,Math.round(bins.length*.016)))lines.push(Math.round((start+i)/2));
      }
      return lines;
    };
    function plausible(xs,ys){
      if(xs.length<3||ys.length<3||xs.length>45||ys.length>130)return false;
      if(xs.at(-1)-xs[0]<Math.max(48,w*.20)||ys.at(-1)-ys[0]<Math.max(32,h*.18))return false;
      if(xs.some((v,i)=>i&&v-xs[i-1]<Math.max(10,w*.009))||ys.some((v,i)=>i&&v-ys[i-1]<Math.max(8,h*.006)))return false;
      const near=(x,y,dx,dy)=>{
        for(let a=Math.max(0,x-dx);a<=Math.min(w-1,x+dx);a++)
          for(let b=Math.max(0,y-dy);b<=Math.min(h-1,y+dy);b++)
            if(gray[b*w+a]<95)return true;
        return false;
      };
      const x0=xs[0], x1=xs.at(-1), y0=ys[0], y1=ys.at(-1);
      const covers=(start,end,hasInk)=>{
        let ink=0,n=0;
        const step=Math.max(1,Math.floor((end-start)/350));
        for(let i=start;i<=end;i+=step){n++;if(hasInk(i))ink++}
        return ink>=n*.62;
      };
      // Measure rule continuity inside the candidate table, not the full photograph.
      if(!xs.every(x=>covers(y0,y1,y=>near(x,y,1,0)))||
         !ys.every(y=>covers(x0,x1,x=>near(x,y,0,1)))) return false;
      // Reject disjoint margin rules or paragraphs with unrelated tall glyphs.
      let crossings=0;
      for(const x of xs)for(const y of ys)if(near(x,y,2,2))crossings++;
      return crossings>=xs.length*ys.length*.65;
    }
    for(const [vertical,horizontal] of [[.43,.45],[.30,.32],[.21,.22]]){
      const xs=peaks(vx,Math.max(16,h*vertical)),ys=peaks(hy,Math.max(24,w*horizontal));
      if(plausible(xs,ys))return {xs,ys};
    }
    return null;
  }
  function eraseRules(gray,w,h,grid){
    const out=new Uint8ClampedArray(gray);
    const {xs,ys}=grid,radius=Math.max(2,Math.min(5,Math.round(Math.max(w,h)*.0025)));
    const x0=xs[0],x1=xs.at(-1),y0=ys[0],y1=ys.at(-1);
    for(const y of ys)for(let yy=Math.max(0,y-radius);yy<=Math.min(h-1,y+radius);yy++)
      out.fill(255,yy*w+Math.max(0,x0-radius),yy*w+Math.min(w,x1+radius+1));
    for(const x of xs)for(let yy=Math.max(0,y0-radius);yy<=Math.min(h-1,y1+radius);yy++)
      out.fill(255,yy*w+Math.max(0,x-radius),yy*w+Math.min(w,x+radius+1));
    return out;
  }
  const arabic=s=>(s.match(/[\u0620-\u063f\u0641-\u064a\u066e-\u06d3]/g)||[]).length;
  const latin=s=>(s.match(/[A-Za-z]/g)||[]).length;
  function rowsFromGrid(words,grid){
    if(!grid||!Array.isArray(words)||words.length>10000)return null;
    const {xs,ys}=grid; if(xs.length<3||ys.length<3)return null;
    const matrix=ys.slice(1).map(()=>xs.slice(1).map(()=>[]));
    const column=(lines,k)=>lines.findIndex((v,i)=>i+1<lines.length&&k>=v&&k<lines[i+1]);
    let good=0,total=0,ar=0,en=0;const seen=new Set();
    for(const word of words){
      const {bbox:b}=word,text=String(word.text||'').trim();
      if(!text||/^[|¦_—]+$/.test(text))continue;
      total++;
      if(!b||![b.x0,b.x1,b.y0,b.y1].every(Number.isFinite)||b.x0>=b.x1||b.y0>=b.y1)continue;
      const x=(b.x0+b.x1)/2,y=(b.y0+b.y1)/2,c=column(xs,x),r=column(ys,y);
      if(c<0||r<0)continue;
      const dx=Math.min(b.x1,xs[c+1])-Math.max(b.x0,xs[c]),dy=Math.min(b.y1,ys[r+1])-Math.max(b.y0,ys[r]);
      // If a recognized word spans grid rules, splitting could silently change values.
      if(dx/(b.x1-b.x0)<.86||dy/(b.y1-b.y0)<.8)return null;
      matrix[r][c].push({text,x,y,height:b.y1-b.y0});good++;ar+=arabic(text);en+=latin(text);seen.add(c);
    }
    if(good<4||good<total*.9||seen.size<2||matrix.filter(row=>row.some(a=>a.length)).length<2)return null;
    const cells=matrix.map(row=>row.map(cell=>{
      if(!cell.length)return '';
      cell.sort((a,b)=>a.y-b.y);const lines=[];
      for(const w of cell){
        const last=lines.at(-1);
        if(last&&Math.abs(last[0].y-w.y)<=Math.max(3,w.height*.5))last.push(w);else lines.push([w]);
      }
      return lines.map(line=>{
        const t=line.map(w=>w.text).join(''),rtl=arabic(t)>0;
        return line.sort((a,b)=>rtl?b.x-a.x:a.x-b.x).map(w=>w.text).join(' ');
      }).join('\n');
    }));
    while(cells.length&&!cells[0].some(Boolean))cells.shift();
    while(cells.length&&!cells.at(-1).some(Boolean))cells.pop();
    return ar>en?cells.map(row=>row.reverse()):cells;
  }
  return {normalize,skew,detectGrid,eraseRules,rowsFromGrid};
});
