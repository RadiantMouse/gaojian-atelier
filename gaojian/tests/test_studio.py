from playwright.sync_api import sync_playwright
from render_fixture import load
import os
from pathlib import Path
OUT=Path(os.environ.get("GJ_TEST_OUT", "screenshots/test-v23"));OUT.mkdir(parents=True,exist_ok=True)
import json
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GJ_CHROMIUM') or None,args=['--no-sandbox','--disable-dev-shm-usage']);pg=b.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1,accept_downloads=True);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 load(pg);pg.screenshot(path=str(OUT/'gaojian-v23-home.png'));pg.locator('#demoHint').click();pg.wait_for_timeout(300)
 assert pg.locator('.studio-focus-mode').count()==1,errors
 assert pg.locator('.focus-source-status').inner_text()=='✓ 原文唯一匹配';assert pg.locator('.focus-highlight').inner_text()=='课堂互评是写作成绩提高的唯一原因'
 assert pg.locator('.studio-issues .issue:visible').count()==1
 pg.screenshot(path=str(OUT/'gaojian-v23-first.png'));print('first',pg.locator('.studio-layout').bounding_box(),pg.locator('.studio-issues').bounding_box())
 pg.locator('.studio-index-item').nth(1).click();assert '学生在期末问卷中普遍认可互评的价值'==pg.locator('.focus-highlight').inner_text();assert '需核实' in pg.locator('.issue:visible').inner_text();pg.screenshot(path=str(OUT/'gaojian-v23-verify.png'))
 pg.locator('.focus-anchor').first.click();assert '唯一原因' in pg.locator('.focus-highlight').inner_text()
 pg.locator('.studio-decision-button[data-choice="采纳建议"]:visible').click();assert pg.locator('.studio-progress-top b').inner_text()=='1 / 2'
 pg.locator('.focus-decision-note:visible summary').click();pg.locator('.focus-note-input:visible').fill('核对原文与细则，保留因果限制。')
 with pg.expect_download() as dl:pg.get_by_role('button',name='导出审定记录').click()
 trace=json.loads(Path(dl.value.path()).read_text());assert trace['issues'][0]['decision']=='采纳建议';assert trace['issues'][0]['facultyReason']=='核对原文与细则，保留因果限制。';assert trace['issues'][0]['decisionAt'];assert trace['mode']=='demo';assert trace['issues'][0]['decisionHistory'][0]['from']=='待审定'
 pg.locator('.studio-next').click();pg.locator('.studio-decision-button[data-choice="保留意见"]:visible').click();assert pg.locator('.studio-progress-top b').inner_text()=='2 / 2';assert pg.locator('.studio-next').is_disabled();pg.screenshot(path=str(OUT/'gaojian-v23-complete.png'))
 with pg.expect_download() as dl:pg.get_by_role('button',name='下载学生版 Word').click()
 content=Path(dl.value.path()).read_text(encoding='utf-8-sig');assert '核对原文与细则，保留因果限制。' not in content;assert '普遍认可' not in content;assert '唯一原因' in content
 pg.get_by_role('button',name='完整意见书').click();assert pg.locator('.studio-issues .issue:visible').count()==2;pg.screenshot(path=str(OUT/'gaojian-v23-list.png'));pg.get_by_role('button',name='三栏审稿',exact=True).click();assert pg.locator('.studio-issues .issue:visible').count()==1
 pg.locator('.studio-search').fill('不存在的词');assert pg.locator('.studio-empty').is_visible();assert pg.locator('.focus-highlight').count()==0;pg.locator('.studio-empty button').click();assert pg.locator('.studio-issues .issue:visible').count()==1
 pg.locator('.studio-index-item').first.click();pg.locator('.issue:visible button').filter(has_text='查看依据').click();pg.wait_for_timeout(200);assert pg.locator('#evidenceView').is_visible();pg.screenshot(path=str(OUT/'gaojian-v23-evidence.png'))
 m=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1);m.on('pageerror',lambda e:errors.append(str(e)));load(m);m.locator('#demoHint').click();m.get_by_role('button',name='查看论文原文').click();assert m.locator('.focus-source').is_visible();assert not m.locator('.studio-issues').is_visible();m.locator('.focus-source').scroll_into_view_if_needed();m.screenshot(path=str(OUT/'gaojian-v23-mobile.png'));m.get_by_role('button',name='批注与审定',exact=True).click();assert m.locator('.studio-issues').is_visible();assert not m.locator('.focus-source').is_visible();print('mobile',m.locator('#sampleView').evaluate('(e)=>[e.scrollWidth,e.clientWidth]'));assert m.locator('#sampleView').evaluate('(e)=>e.scrollWidth<=e.clientWidth');print('errors',errors);assert not errors,errors
 # synthetic input uses the same production renderReport and source matching code.
 pg.locator('#evidenceView').evaluate('(e)=>e.close()');pg.evaluate("""()=>renderReport({demo:true,issues:[{by:'测试',priority:'高',problem:'重复匹配测试',quote:'互评',basis:'测试',suggestion:'测试',check:'text'},{by:'测试',priority:'低',problem:'未匹配测试',quote:'原文绝无此句XYZ',basis:'测试',suggestion:'测试',check:'external'}]},true)""")
 assert '匹配' in pg.locator('.focus-source-status').inner_text();assert '需确认' in pg.locator('.focus-source-status').inner_text();assert pg.locator('.focus-hit-nav button').count()==2
 old=pg.locator('.focus-highlight').evaluate('(e)=>e.parentElement.parentElement.querySelector(".focus-paragraph-gutter span").textContent');pg.get_by_role('button',name='下一处匹配').click();assert pg.locator('.focus-hit-nav span').inner_text().startswith('2/');new=pg.locator('.focus-highlight').evaluate('(e)=>e.parentElement.parentElement.querySelector(".focus-paragraph-gutter span").textContent');assert old!=new
 pg.locator('.studio-index-item').nth(1).click();assert '未找到' in pg.locator('.focus-source-status').inner_text();assert pg.locator('.focus-highlight').count()==0;assert pg.locator('.focus-verification-banner:visible').count()==1
 pg.evaluate("window.dispatchEvent(new Event('beforeprint'))");assert pg.locator('#printSheet .issue').count()==2;assert pg.locator('#printSheet .focus-hide').count()==0;pg.evaluate("window.dispatchEvent(new Event('afterprint'))");assert not errors,errors
 print('edge cases, export, and print assertions passed')
 b.close()
