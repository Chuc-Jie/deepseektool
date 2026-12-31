// node scriptcat-crop.cjs <raw folder> <output folder>
// Light theme, centered dialogs. Keep the original screenshots for review.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const [, , input, output] = process.argv;
if (!output || path.resolve(input) === path.resolve(output)) throw Error('Use separate input and output folders');
(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage();
    fs.mkdirSync(output, {recursive:true});
    for (const key of ['table','fold','settings','code','format','templates','select']) {
      const src = fs.readFileSync(path.join(input, 'raw-'+key+'.png')).toString('base64');
      const result = await page.evaluate(async ({key,src}) => {
        const img = new Image();
        img.src='data:image/png;base64,'+src;
        await img.decode();
        const {width:w,height:h}=img;
        const c=document.createElement('canvas'), ctx=c.getContext('2d');
        c.width=w; c.height=h; ctx.drawImage(img,0,0);
        const data=ctx.getImageData(0,0,w,h).data;
        const bounds=(match,minRow,minCol)=>{
          const rows=new Uint32Array(h), cols=new Uint32Array(w);
          for(let y=0;y<h;y++) for(let x=0;x<w;x++){
            const i=(y*w+x)*4;
            if(match(x,y,data[i],data[i+1],data[i+2])){rows[y]++;cols[x]++;}
          }
          const edges=(arr,n)=>[arr.findIndex(v=>v>=n),arr.findLastIndex(v=>v>=n)+1];
          return [...edges(cols,minCol),...edges(rows,minRow)];
        };
        let box;
        if(key==='table'||key==='fold'){
          // Find the main table or code background, then include its tools.
          const table=key==='table';
          box=bounds((x,y,r,g,b)=>x>w*.12&&x<w*.88&&y>h*.08&&y<h*.83&&
            (table?r>=240&&r<=248&&r===g&&g===b:b>r+6&&r>210&&r<245),w*.16,24);
          if(table){
            const tools=bounds((x,y,r,g,b)=>x>box[0]&&x<w*.85&&y>=box[2]&&y<box[3]&&r<220,1,3);
            box[1]=Math.max(box[1],tools[1]+10);
          }
        } else if(key==='select'){
          const bar=bounds((x,y,r,g,b)=>y>h*.90&&b>170&&b-r>125,60,8);
          const top=bar[2]-16;
          const labels=bounds((x,y,r,g,b)=>y>top+3&&y<h-3&&r<170,1,2);
          box=[labels[0]-36,labels[1]+36,top,h];
        } else if(key==='settings'){
          box=bounds((x,y,r,g,b)=>y<h*.98&&r>223&&g>223&&b>223,w*.28,h*.15);
        } else {
          box=bounds((x,y,r,g,b)=>r===255&&g===255&&b===255,w*.22,h*.1);
        }
        const pad=key==='select'?0:28;
        const [l,r,t,b]=box.map(Math.round);
        if(!['table','fold','select'].includes(key) && Math.abs(l+r-w)>15) throw Error('Off-center dialog: '+key);
        if(l<pad||t<pad||r+pad>w||b+pad>h||r-l<350||b-t<50)throw Error(key+' invalid crop '+box);
        c.width=r-l+2*pad; c.height=b-t+2*pad;
        ctx.drawImage(img,pad-l,pad-t);
        const png=c.toDataURL();
        const ratio=Math.min(480/c.width,360/c.height);
        const thumb=document.createElement('canvas');
        thumb.width=c.width*ratio;thumb.height=c.height*ratio;
        thumb.getContext('2d').drawImage(c,0,0,thumb.width,thumb.height);
        return {png,thumb:thumb.toDataURL(),box};
      },{key,src});
      console.log(key,result.box);
      for(const prop of ['png','thumb']) fs.writeFileSync(path.join(prop==='png'?output:input,key+'.png'),Buffer.from(result[prop].split(',')[1],'base64'));
    }
  } finally {await browser.close();}
})();
