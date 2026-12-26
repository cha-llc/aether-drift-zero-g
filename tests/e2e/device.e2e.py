#!/usr/bin/env python3
"""Chromium device emulation and service-worker offline smoke; not physical Safari."""
import functools,http.server,socketserver,threading,pathlib
from playwright.sync_api import sync_playwright,expect
ROOT=pathlib.Path(__file__).resolve().parents[2]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_address[1]}'
try:
  with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    c=b.new_context(viewport={'width':390,'height':844},has_touch=True,device_scale_factor=2)
    pg=c.new_page()
    pg.goto(url+'/index.html')
    pg.wait_for_function("navigator.serviceWorker.controller !== null",timeout=60000)
    pg.locator('#btn-intro-start').click()
    expect(pg.locator('#btn-launch')).to_be_visible()
    expect(pg.locator('#pwa-status')).to_have_text('PWA OFFLINE READY',timeout=20000)
    assert pg.evaluate("fetch('/audio/mysong35.mp3',{headers:{Range:'bytes=0-31'}}).then(r=>r.status)") == 206
    c.set_offline(True)
    pg.reload()
    expect(pg.locator('#btn-launch')).to_be_visible(timeout=15000)
    pg.locator('#btn-launch').click()
    pg.locator('#btn-briefing-go').click()
    expect(pg.locator('#touch-fire')).to_be_visible()
    expect(pg.locator('#rotate-prompt')).not_to_be_visible()
    for width,height in [(390,844),(844,390),(820,1180),(1180,820),(320,640)]:
      pg.set_viewport_size({'width':width,'height':height})
      pad=pg.locator('#touch-pad').bounding_box(); fire=pg.locator('#touch-fire').bounding_box()
      assert 0<=pad['x'] and pad['x']+pad['width']<=width+1
      assert 0<=fire['x'] and fire['x']+fire['width']<=width+1
      assert pad['x']+pad['width']<=fire['x'] or fire['x']+fire['width']<=pad['x']
    pg.locator('#btn-pause').click()
    expect(pg.locator('#btn-resume')).to_be_visible()
    c.close();b.close()
  print('PASS: offline shell, cached media range, portrait/landscape touch layout and offline sortie.')
finally:
  server.shutdown()
