#!/usr/bin/env python3
"""三種色調（真實航照／電影暖調／紙本地圖）的比較截圖。同一位置、同一視角，只換色調。"""
import asyncio, json, os
from playwright.async_api import async_playwright
URL = os.environ.get('SIM_URL', 'https://franco9298-afk.github.io/Isle-Trails/beta/')
ROUTES = os.environ.get('SIM_ROUTES', 'xue-main hehuan-north x002').split()
OUT = os.environ.get('SIM_OUT', 'shots')
SPOTS = [('tp', .35), ('drone', .62), ('over', .5)]
async def main():
    os.makedirs(OUT, exist_ok=True); rep = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
        c = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Taipei', color_scheme='light')
        await c.add_init_script("try{localStorage.setItem('isle.onb','1')}catch(e){}")
        pg = await c.new_page(); errs = []; pg.set_default_timeout(150000)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL, wait_until='networkidle'); await pg.wait_for_timeout(2500)
        for rid in ROUTES:
            try:
                await pg.evaluate(f"routeModel('{rid}').then(simOpen)")
                for _ in range(300):
                    await pg.wait_for_timeout(300)
                    if await pg.evaluate("!!(SIM&&SIM.g&&SIM.imgState==='ok')"): break
                for v, f in SPOTS:
                    await pg.evaluate(f"document.querySelector('[data-smv={v}]').click();simSeek(SIM.path.len*{f})")
                    for _ in range(80):
                        await pg.wait_for_timeout(250)
                        if not await pg.evaluate("SIM.detLoading||SIM.shJob"): break
                    await pg.wait_for_timeout(800)
                    for lk in ['real', 'warm', 'paper']:
                        await pg.evaluate(f"SIM.look='{lk}';simFrame()"); await pg.wait_for_timeout(400)
                        await pg.screenshot(path=f'{OUT}/look_{rid}_{v}_{lk}.jpg', type='jpeg', quality=86)
                rep[rid] = await pg.evaluate("({img:SIM.imgState,q:SIM.q,time:SIM.timeOn})")
                await pg.evaluate("$('#smx').click()"); await pg.wait_for_timeout(500)
            except Exception as e:
                rep[rid] = {'error': str(e)[:300]}
        rep['_errors'] = errs[:20]
        json.dump(rep, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
        await b.close()
asyncio.run(main())
