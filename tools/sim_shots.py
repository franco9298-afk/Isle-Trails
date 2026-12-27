#!/usr/bin/env python3
"""用真實地形與航照替路程模擬截圖（GitHub Actions 上執行，結果推到 qa-shots 分支）。"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
URL = os.environ.get('SIM_URL', 'https://franco9298-afk.github.io/Isle-Trails/beta/')
ROUTES = os.environ.get('SIM_ROUTES', 'xue-main yushan-main hehuan-north jiaming nanhu').split()
OUT = os.environ.get('SIM_OUT', 'shots')
POS = [float(x) for x in os.environ.get('SIM_POS', '0.15 0.55 0.9').split()]
async def main():
    os.makedirs(OUT, exist_ok=True); report = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
        c = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Asia/Taipei', color_scheme='light')
        await c.add_init_script("try{localStorage.setItem('isle.onb','1');localStorage.setItem('isle.simdep',JSON.stringify('07:00'))}catch(e){}")
        pg = await c.new_page(); errs = []; pg.set_default_timeout(150000)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        await pg.goto(URL, wait_until='networkidle'); await pg.wait_for_timeout(2500)
        for rid in ROUTES:
            info = {}
            try:
                await pg.evaluate(f"routeModel('{rid}').then(simOpen)")
                for _ in range(200):
                    await pg.wait_for_timeout(300)
                    st = await pg.evaluate("SIM&&SIM.g?SIM.imgState:null")
                    if st and st != 'loading': break
                info = await pg.evaluate("({img:SIM.imgState,dem:SIM.g.dem,local:SIM.g.local,demZ:SIM.g.demZ,imgZ:SIM.g.img.z,built:SIM.m.built,cell:Math.round(SIM.g.cell),note:$('#smnote').textContent,attr:$('#smattr').textContent})")
                for v in ['fp', 'tp', 'drone', 'over']:
                    await pg.evaluate(f"document.querySelector('[data-smv={v}]').click()")
                    for i, f in enumerate(POS if v != 'over' else [POS[1]]):
                        await pg.evaluate(f"simSeek(SIM.path.len*{f})")
                        for _ in range(60):  # 等近處航照與細網格
                            await pg.wait_for_timeout(250)
                            if not await pg.evaluate("SIM.detLoading"): break
                        for _ in range(40):  # 等陰影算完
                            await pg.wait_for_timeout(100)
                            if not await pg.evaluate("SIM.shJob"): break
                        await pg.wait_for_timeout(400)
                        await pg.screenshot(path=f'{OUT}/{rid}_{v}_{i}.jpg', type='jpeg', quality=82)
                # 清晨光線（雲海、長影子）
                await pg.evaluate("SIM.dep='06:00';document.querySelector('[data-smv=tp]').click();simSeek(SIM.path.len*0.14)")
                for _ in range(40):
                    await pg.wait_for_timeout(120)
                    if not await pg.evaluate("SIM.shJob||SIM.detLoading"): break
                await pg.wait_for_timeout(500); await pg.screenshot(path=f'{OUT}/{rid}_dawn_tp.jpg', type='jpeg', quality=82)
                await pg.evaluate("document.querySelector('[data-smv=drone]').click()"); await pg.wait_for_timeout(1500)
                await pg.screenshot(path=f'{OUT}/{rid}_dawn_drone.jpg', type='jpeg', quality=82)
                await pg.evaluate("document.querySelector('[data-smv=fp]').click()"); await pg.wait_for_timeout(1500)
                await pg.screenshot(path=f'{OUT}/{rid}_dawn_fp.jpg', type='jpeg', quality=82)
                # 山頂環景：遠景、山名、雲海
                await pg.evaluate("SIM.dep='04:30';document.querySelector('[data-smv=fp]').click();simSeek(SIM.A.filter(a=>a.w.t==='peak').pop().s)")
                for k, yaw in enumerate([0, 1.57, 3.14, 4.71]):
                    await pg.evaluate(f"SIM.tg.yaw=SIM.cs.yaw={yaw};SIM.tg.el=SIM.cs.el=0.05;simFrame()")
                    for _ in range(40):
                        await pg.wait_for_timeout(120)
                        if not await pg.evaluate("SIM.shJob||SIM.detLoading"): break
                    await pg.evaluate("simFrame()"); await pg.wait_for_timeout(300)
                    await pg.screenshot(path=f'{OUT}/{rid}_pano_{k}.jpg', type='jpeg', quality=82)
                info['labels'] = await pg.evaluate("SIM.pkN||0")
                info['perf'] = await pg.evaluate("(()=>{var t=performance.now();for(var i=0;i<10;i++)simFrame();return Math.round((performance.now()-t)/10)})()")
                info['trees'] = await pg.evaluate("SIM.tr?SIM.tr.n/6:0")
                info['cloudH'] = await pg.evaluate("[SIM.cloudH,SIM.cloudOk]")
                await pg.evaluate("$('#smx').click()"); await pg.wait_for_timeout(300)
            except Exception as e:
                info['error'] = str(e)
            report[rid] = info
        report['_errors'] = errs[:50]
        await b.close()
    json.dump(report, open(f'{OUT}/report.json', 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(report, ensure_ascii=False, indent=1))
asyncio.run(main())
