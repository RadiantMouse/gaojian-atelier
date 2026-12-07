from pathlib import Path
from playwright.sync_api import sync_playwright
from render_fixture import load
import os
out=Path(os.environ.get('GJ_TEST_OUT','screenshots/test-v25'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('GJ_CHROMIUM') or None,args=['--no-sandbox','--disable-dev-shm-usage'])
    errors=[]
    for width,height in [(1440,900),(1280,800),(390,844)]:
        pg=b.new_page(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=width<500,has_touch=width<500)
        pg.on('pageerror',lambda e:errors.append(str(e)))
        load(pg);pg.wait_for_timeout(450)
        assert pg.locator('.desk-hero').evaluate("e=>getComputedStyle(e).backgroundImage.includes('url(')")
        assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        btn=pg.locator('.atelier-scene-toggle');assert btn.get_attribute('aria-pressed')=='false'
        pg.screenshot(path=str(out/f'home-{width}.png'))
        btn.click();assert btn.get_attribute('aria-pressed')=='true';assert pg.locator('body').evaluate("e=>e.classList.contains('atelier-focus')")
        assert not pg.locator('.desk-hero').evaluate("e=>getComputedStyle(e).backgroundImage.includes('url(')")
        assert pg.evaluate("localStorage.getItem('gj_atelier_focus')")=='1'
        if width==1440:pg.screenshot(path=str(out/'focus-desktop.png'))
        btn.click();assert btn.get_attribute('aria-pressed')=='false'
        if width==1440:
            pg.locator('#loadExamplePaper').click();bb=pg.locator('#startBtn').bounding_box();assert bb['y']+bb['height']<=height,(height,bb)
            pg.screenshot(path=str(out/'home-ready.png'))
            pg.locator('#heroLibBtn').click();pg.wait_for_timeout(300);assert pg.locator('#libView').is_visible();pg.screenshot(path=str(out/'library.png'));pg.locator('#libView').evaluate('e=>e.close()');pg.locator('#demoHint').click();pg.wait_for_timeout(200);assert pg.locator('#sampleView .sample-head').evaluate("e=>getComputedStyle(e).backgroundImage.includes('url(')");pg.screenshot(path=str(out/'review.png'))
        pg.close()
    assert not errors,errors; print('ATELIER: desktop/mobile image, focus mode, storage, overflow, 900px CTA, reference library PASSED')
    b.close()
