#!/usr/bin/env python3
"""除錯：同一畫面切換不同算圖設定各拍一張。"""
import asyncio, os
from playwright.async_api import async_playwright
URL = os.environ.get('SIM_URL', 'https://franco9298-afk.github.io/Isle-Trails/beta/')
OUT = os.environ.get('SIM_OUT', 'shots')
async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
        c = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, timezone_id='Asia/Taipei')
        await c.add_init_script("try{localStorage.setItem('isle.onb','1');localStorage.setItem('isle.simdep',JSON.stringify('07:00'))}catch(e){}")
        pg = await c.new_page(); pg.set_default_timeout(120000)
        await pg.goto(URL, wait_until='networkidle'); await pg.wait_for_timeout(2500)
        await pg.evaluate("routeModel('xue-main').then(simOpen)")
        for _ in range(200):
            await pg.wait_for_timeout(300)
            if await pg.evaluate("SIM&&SIM.g&&SIM.imgState!=='loading'"): break
        await pg.evaluate("document.querySelector('[data-smv=drone]').click();simSeek(SIM.path.len*0.55)")
        for _ in range(60):
            await pg.wait_for_timeout(250)
            if not await pg.evaluate("SIM.detLoading"): break
        for d in ['', 'noamb', 'nosky', 'lo', 'noamb nosky lo']:
            await pg.evaluate(f"window.__SIMDBG='{d}';simFrame()"); await pg.wait_for_timeout(2500)
            await pg.screenshot(path=f"{OUT}/dbg_{d.replace(' ','_') or 'base'}.jpg", type='jpeg', quality=85)
        await b.close()
asyncio.run(main())
