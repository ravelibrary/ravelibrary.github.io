import sys, asyncio
from playwright.async_api import async_playwright
BASE='http://localhost:8765/'
async def main():
    pages = sys.argv[1:] or ['#/']
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name,(w,h,scale) in {'m':(390,844,2),'d':(1280,860,1)}.items():
            ctx = await b.new_context(viewport={'width':w,'height':h}, device_scale_factor=scale)
            pg = await ctx.new_page()
            errs=[]
            pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
            pg.on('pageerror', lambda e: errs.append('PAGEERROR '+str(e)))
            for i,h_ in enumerate(pages):
                hh, *acts = h_.split('|')
                await pg.goto('about:blank'); await pg.goto(BASE+hh); await pg.wait_for_timeout(600)
                for a in acts:
                    try:
                        await pg.click(a, timeout=3000)
                    except Exception as e:
                        errs.append('CLICK FAIL '+a+' '+str(e)[:80])
                    await pg.wait_for_timeout(500)
                fn=f"test/shots/{name}-{i}.png"
                await pg.screenshot(path=fn, full_page=False)
            print(name, 'errors:', [e for e in errs if 'fonts.g' not in e and 'ERR_' not in e][:6])
            await ctx.close()
        await b.close()
asyncio.run(main())
