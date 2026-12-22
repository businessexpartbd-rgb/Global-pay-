"""Admin-only UI regression with mocked local API and the built Worker HTML."""
import json, os, threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

root=os.path.join(os.getcwd(),'dist','client')
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
row={'id':'fixture-deposit','kind':'deposit','provider':'nagad','sender':'01700000001','destination':'0987654321098765','trx':'FIXTURE123','amount':5000,'status':'pending','created':1760000000000,'user_name':'Fixture user','user_phone':'01700000001'}
provider={'id':'fixture-nagad','provider':'nagad','destination':row['destination'],'account_type':'personal','enabled':True}
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('GP_TEST_CHROME'),headless=True,args=['--no-sandbox'])
  for lang in ('bn','en'):
   ctx=browser.new_context(viewport={'width':360,'height':780},service_workers='block')
   page=ctx.new_page()
   deadline=int(time.time()*1000)+120000
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   def api(route):
    b=route.request.post_data_json;a=b['action']
    data={'admin-session':{'authenticated':True,'unlockUntil':deadline},
          'feed':{'rows':[],'stats':[],'notifications':[],'owner':{'email':'fixture@example.test','emailVerified':True}},
          'ledger-queue':{'pending':[row],'all':[row],'channels':[provider],'banks':[],'bankReceipts':[]},
          'ledger-history':{'rows':[row] if b.get('provider','') in ('','nagad') else [],'next':None},
          'ledger-list':{'orders':[row],'providers':[provider],'audit':[],'summary':{}},
          'ledger-support-list':{'tickets':[]},'requests':{'rows':[]},
          'ledger-manual-list':{'rows':[]},'ledger-bill-list':{'categories':[],'billers':[],'orders':[]},
          'team-list':{'members':[],'capacity':5}}.get(a,{})
    if a=='calc-lock':data={'ok':True}
    if a=='calc-unlock':data={'state':'passcode' if b.get('code')=='12345' else 'none'}
    if a=='calc-keepalive':data={'unlockUntil':int(time.time()*1000)+120000}
    route.fulfill(status=200,json=data)
   page.route('**/app/control',api)
   page.route('https://challenges.cloudflare.com/**',lambda r:r.abort())
   page.clock.install()
   page.goto(base+'/test-admin-'+lang+'.html')
   page.locator('#panel').wait_for(state='visible')
   page.locator('#arb-list .arb-card').first.wait_for(state='visible')
   assert page.locator('#admin-support-section').is_visible()
   assert page.locator('#arb-list img[src="/images/nagad.png"]').count()==1
   assert row['destination'] in page.locator('#arb-list').inner_text()
   for width in (320,360,390,768,1280):
    page.set_viewport_size({'width':width,'height':780})
    assert page.evaluate('document.documentElement.scrollWidth')==width,(lang,width,'overflow')
    links=page.locator('.admin-nav-grid a')
    assert links.count()==11
    for link in links.all():
     box=link.bounding_box()
     assert box and box['x']>=0 and box['x']+box['width']<=width+1,(lang,width)
    if width<=390:assert links.nth(0).bounding_box()['y']==links.nth(1).bounding_box()['y'] and links.nth(2).bounding_box()['y']>links.nth(0).bounding_box()['y']
   page.locator('[data-arb-tab="all"]').click()
   page.locator('#arb-list img[src="/images/nagad.png"]').wait_for()
   page.locator('#arb-provider').select_option('bkash')
   page.wait_for_function("!document.querySelector('#arb-list .arb-card')")
   page.locator('[data-admin-nav="ledger-admin"]').click()
   page.locator('#ledger-admin').wait_for(state='visible')
   page.locator('#ledger-channels img[src="/images/nagad.png"]').wait_for()
   assert page.locator('#admin-section-dialog').is_visible()
   page.locator('#admin-dialog-close').click()
   assert page.locator('#admin-section-dialog').is_hidden()
   for link in page.locator('.admin-nav-grid a').all():
    target=link.get_attribute('data-admin-nav')
    link.click()
    assert page.locator('#admin-section-dialog').is_visible(),target
    assert page.locator('#admin-dialog-content #'+target).count()==1,target
    assert page.locator('#admin-dialog-content > :is(section,details)').is_visible(),target
    page.locator('#admin-dialog-close').click()
    assert page.locator('#admin-section-dialog').is_hidden(),target
   page.locator('#admin-clear-cache').click()
   page.wait_for_function("document.querySelector('#status').textContent.includes('Cache cleared') || document.querySelector('#status').textContent.includes('ক্যাশ পরিষ্কার হয়েছে')")
   page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide'))")
   page.locator('#calc-shell').wait_for(state='visible')
   assert page.locator('#panel').is_hidden()
   for digit in '12345':page.locator('[data-num="'+digit+'"]').click()
   page.locator('#passcode-modal').wait_for(state='visible')
   assert page.locator('#panel').is_hidden()
   assert not errors,errors
   ctx.close()
  browser.close()
 print('Admin bilingual mobile/tablet/desktop, navigation, provider icons, filters and calculator exit lock passed')
finally:server.shutdown()
