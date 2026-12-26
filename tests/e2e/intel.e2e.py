#!/usr/bin/env python3
"""Real headless Chromium checks and screenshot captures from the built branch.
These are emulated viewport checks, not physical iPad Safari certification."""
import functools, http.server, socketserver, threading, pathlib, os, json
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parents[2]
DIST=ROOT/'dist'
ART=ROOT/'qa-artifacts';ART.mkdir(exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(DIST)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_address[1]}'
errors=[]
def route_api(route):
    # No production API calls or writes; test existing local/offline fallback UI.
    endpoint=route.request.url.split('/api/')[-1].split('?')[0]
    resp={'health':{'ok':True,'db':'local-fallback'},'coop':{'ok':True,'mode':'local','rooms':[]},'leaderboard':{'ok':True,'mode':'local','scores':[]},'profile':{'ok':True,'mode':'local','profile':None}}
    route.fulfill(status=200,content_type='application/json',body=json.dumps(resp.get(endpoint,{'ok':True,'mode':'local'})))
def setup(browser,width,height,touch=False):
    c=browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1,has_touch=touch,accept_downloads=True)
    c.route('**/api/**',route_api)
    page=c.new_page();page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(url+'/index.html',wait_until='domcontentloaded')
    expect(page.locator('#btn-intro-start')).to_be_visible(timeout=15000)
    page.locator('#btn-intro-start').click()
    expect(page.locator('#btn-intel')).to_be_visible(timeout=15000)
    return c,page
try:
  with sync_playwright() as p:
    kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']}
    if os.getenv('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
    b=p.chromium.launch(**kwargs)
    c,page=setup(b,1280,720)
    page.screenshot(path=str(ART/'desktop-hangar.png'))
    page.locator('#btn-intel').click();expect(page.locator('#intel-console')).to_be_visible()
    expect(page.get_by_text('Flight career — VANGUARD')).to_be_visible()
    page.screenshot(path=str(ART/'desktop-intel-career.png'))
    page.get_by_role('button',name='Operations',exact=True).click()
    toggle=page.get_by_label('Enable enhanced gameplay for the next eligible sortie')
    expect(toggle).not_to_be_checked();toggle.check()
    page.get_by_role('button',name='Flight settings',exact=True).click()
    page.get_by_label('Touch control layout').select_option('left')
    page.get_by_label('Touch target size').select_option('large')
    page.get_by_label('High-contrast HUD and Intel console').check()
    expect(page.locator('#game-shell')).to_have_attribute('data-intel-hand','left')
    expect(page.locator('#game-shell')).to_have_attribute('data-intel-size','large')
    page.get_by_role('button',name='Flight lab',exact=True).click()
    page.get_by_role('button',name='START DRILL').click()
    target=page.locator('.intel-target.target')
    expect(target).to_have_count(1);target.click()
    expect(page.locator('.intel-drill-status')).to_contain_text('1 hits')
    page.get_by_role('button',name='Archive',exact=True).click()
    expect(page.get_by_text('Helios mission archive')).to_be_visible()
    page.get_by_role('button',name='CLOSE',exact=True).click()
    expect(page.locator('#intel-console')).not_to_be_visible()
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#btn-intel')).to_be_visible(timeout=15000)
    expect(page.locator('#game-shell')).to_have_attribute('data-intel-hand','left')
    page.locator('#btn-launch').click();expect(page.locator('#btn-briefing-go')).to_be_visible()
    page.locator('#btn-briefing-go').click();expect(page.locator('#flight-hud')).to_be_visible()
    page.keyboard.down('Space');page.wait_for_timeout(1400);page.keyboard.up('Space')
    page.screenshot(path=str(ART/'desktop-flight.png'))
    page.locator('#btn-pause').click();expect(page.locator('#btn-resume')).to_be_visible()
    page.locator('#btn-abort').click();expect(page.locator('#btn-intel')).to_be_visible()
    # Tablet view: actual HTML/CSS and WebGL with touch-enabled viewport, not Safari hardware.
    c.close();tablet,pg=setup(b,1180,820,True)
    pg.locator('#btn-intel').click();pg.get_by_role('button',name='Flight settings',exact=True).click()
    pg.get_by_label('Touch control layout').select_option('left');pg.get_by_label('Touch target size').select_option('large')
    pg.get_by_role('button',name='CLOSE',exact=True).click();pg.locator('#btn-launch').click();pg.locator('#btn-briefing-go').click()
    expect(pg.locator('#touch-pad')).to_be_visible();expect(pg.locator('#touch-fire')).to_be_visible()
    pad=pg.locator('#touch-pad').bounding_box();fire=pg.locator('#touch-fire').bounding_box()
    assert pad['x']>fire['x'],'left-handed layout must switch stick and actions'
    pg.screenshot(path=str(ART/'tablet-touch-flight.png'));tablet.close()
    c=b.new_context(viewport={'width':1280,'height':900},accept_downloads=True);p2=c.new_page();p2.on('pageerror',lambda error:errors.append(str(error)))
    p2.goto(url+'/command/index.html');expect(p2.get_by_role('heading',name='TAKE BACK THE HELIOS RING.')).to_be_visible()
    p2.screenshot(path=str(ART/'command-center.png'),full_page=True)
    p2.locator('#device').select_option('iPad Safari');p2.locator('#title').fill('QA sample');p2.locator('#steps').fill('Open sandbox preview. Expected report export.')
    with p2.expect_download() as download:p2.get_by_role('button',name='Create local report').click()
    assert download.value.suggested_filename=='aether-beta-report.json'
    expect(p2.locator('#report-status')).to_contain_text('Nothing was automatically uploaded')
    assert not errors,errors
    b.close()
  print('PASS: Intel career/operations/training/archive, persistent settings, enhanced flight smoke, tablet layout, local feedback export; 5 screenshots captured.')
finally:
  server.shutdown()
