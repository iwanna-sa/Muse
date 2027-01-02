import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

export async function checkPublished(probe,next) {
  const id='12345678-abcd-4000-8000-123456789abc';
  const image=await sharp({create:{width:4,height:6,channels:3,background:'blue'}}).webp().toBuffer();
  const card={id,title:'Guest study',credit:'Test creator'};
  let published=true;
  const upstream=createServer((req,res)=>{
    res.setHeader('Content-Type','application/json');
    const {pathname,searchParams}=new URL(req.url,'http://localhost');
    if(pathname==='/v1/discover/latest') {
      const matches=(!searchParams.has('q') || searchParams.get('q')==='Guest') && searchParams.get('platform')!=='mobile';
      return res.end(JSON.stringify({items:published && matches?[card]:[]}));
    }
    if(published && req.url===`/v1/discover/thumb-${id}`) {
      res.setHeader('Content-Type','image/webp');
      return res.end(image);
    }
    if(published && req.url===`/v1/discover/${id}`) {
      return res.end(JSON.stringify({...card,description:'A local original.',image:image.toString('base64')}));
    }
    res.statusCode=404;
    res.end('{}');
  });
  upstream.listen(0,'127.0.0.1');
  await once(upstream,'listening');
  try {
    await probe('apps/web',[next,'start','-H','127.0.0.1'],'/',async(_res,url)=>{
      const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
      try {
        const page=await browser.newPage();
        await page.goto(url);
        const link=page.getByRole('link',{name:card.title});
        await link.waitFor();
        assert.equal(await link.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth;}),4);
        await page.getByRole('searchbox').first().fill('Guest');
        await page.getByRole('searchbox').first().press('Enter');
        await page.waitForURL('**/search/results?q=Guest');
        await page.getByRole('button',{name:'Mobile',exact:true}).click();
        await page.getByText('No matching ideas.').waitFor();
        await page.reload();
        await page.getByText('No matching ideas.').waitFor();
        await page.getByRole('button',{name:'Web',exact:true}).click();
        await link.click();
        await page.getByRole('heading',{name:card.title}).waitFor();
        await page.getByText('A local original.').waitFor();
        published=false;
        await page.reload();
        await page.getByText('This idea is no longer available.').waitFor();
        await page.getByRole('link',{name:'Back to Discover'}).click();
        await page.getByText('No ideas have been published yet.').waitFor();
      } finally {await browser.close();}
    },{MUSE_MEDIA_MODE:'local-images',MUSE_AUTH_FLOWS:'local-email',MUSE_API_ORIGIN:`http://127.0.0.1:${upstream.address().port}`});
  } finally {upstream.closeAllConnections();await new Promise(done=>upstream.close(done));}
}
