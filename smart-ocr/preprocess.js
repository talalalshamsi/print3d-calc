// Browser-portable pixel processing: no dependencies, accepts grayscale.
function preprocess(gray,w,h) {
 // 9.0.5: the blur grows slower than the image (sqrt of the size ratio),
 // so at the label reader's new 2560px working size small print keeps
 // relatively more contrast instead of being washed out; at 1440px and
 // below sigma is exactly the old 9 and nothing changes.
 const n=w*h, sigma=9*Math.sqrt(Math.max(1,Math.max(w,h)/1440)), rad=Math.ceil(4*sigma), kernel=[];
 let sum=0; for(let k=-rad;k<=rad;k++){const x=Math.exp(-k*k/(2*sigma*sigma));kernel.push(x);sum+=x;}
 const temp=new Float32Array(n), blur=new Float32Array(n);
 function reflect(x,l){if(x<0)return -x-1;if(x>=l)return 2*l-1-x;return x}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let k=-rad;k<=rad;k++)a+=gray[y*w+reflect(x+k,w)]*kernel[k+rad];temp[y*w+x]=a/sum}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let k=-rad;k<=rad;k++)a+=temp[reflect(y+k,h)*w+x]*kernel[k+rad];blur[y*w+x]=a/sum}
 const b=new Uint8Array(n), m=new Uint8Array(n), hm=new Uint8Array(n);
 for(let i=0;i<n;i++)b[i]=gray[i]<blur[i]-16?1:0
 const minH=Math.max(40,Math.floor(w*.09)),minV=Math.max(40,Math.floor(h*.06));
 for(let y=0;y<h;y++){let s=0;for(let x=0;x<=w;x++){if(x<w&&b[y*w+x])continue;if(x-s>=minH)for(let z=s;z<x;z++)hm[y*w+z]=m[y*w+z]=1;s=x+1}}
 for(let x=0;x<w;x++){let s=0;for(let y=0;y<=h;y++){if(y<h&&b[y*w+x])continue;if(y-s>=minV)for(let z=s;z<y;z++)m[z*w+x]=1;s=y+1}}
 // Connected components in horizontal line mask, then select broad rules.
 const visited=new Uint8Array(n), q=new Int32Array(n), spans=[];
 for(let i=0;i<n;i++)if(hm[i]&&!visited[i]){
 let start=0,end=1;q[0]=i;visited[i]=1;let x0=w,x1=0,y0=h,y1=0;
 while(start<end){const p=q[start++],x=p%w,y=(p/w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
 for(const [r,ok] of [[p-1,x>0],[p+1,x<w-1],[p-w,y>0],[p+w,y<h-1]])if(ok&&hm[r]&&!visited[r]){visited[r]=1;q[end++]=r}}
 if(x1-x0+1>=w*.5)spans.push({x0,x1:x1+1,y0,y1:y1+1});
 }
 let x0=0,y0=0,x1=w,y1=h;if(spans.length>=3){
 x0=Math.max(0,Math.min(...spans.map(s=>s.x0))-15);x1=Math.min(w,Math.max(...spans.map(s=>s.x1))+15);
 y0=Math.max(0,Math.min(...spans.map(s=>s.y0))-15);y1=Math.min(h,Math.max(...spans.map(s=>s.y1))+15)}
 const out=new Uint8Array((x1-x0)*(y1-y0));let at=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
 let ink=!!b[y*w+x];if(ink){for(let dy=-2;dy<=2&&ink;dy++)for(let dx=-2;dx<=2;dx++)if(Math.abs(dx)+Math.abs(dy)<=2&&x+dx>=0&&x+dx<w&&y+dy>=0&&y+dy<h&&m[(y+dy)*w+x+dx]){ink=false;break}}
 out[at++]=ink?0:255}
 return {data:out,width:x1-x0,height:y1-y0,crop:{x0,y0,x1,y1},lines:spans.length}
}
self.onmessage=({data:{gray,w,h}})=>{try{const r=preprocess(new Uint8Array(gray),w,h);self.postMessage(r,[r.data.buffer])}catch(e){self.postMessage({error:String(e)})}};
