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
   ctx=browser.new_context(viewport={'width':360,'height':780},service_workers='block',permissions=['clipboard-read','clipboard-write'])
   page=ctx.new_page()
   deadline=int(time.time()*1000)+120000
   authenticated=True
   uid='38063bba-e10d-4e2b-8bd2-0e49973cc598'
   credit_requests=[];errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   def api(route):
    b=route.request.post_data_json;a=b['action']
    if a=='admin-session' and not authenticated:
     route.fulfill(status=401,json={});return
    data={'admin-session':{'authenticated':True,'unlockUntil':deadline},
          'feed':{'rows':[],'stats':[],'notifications':[],'owner':{'email':'fixture@example.test','emailVerified':True}},
          'ledger-queue':{'pending':[row],'all':[row],'channels':[provider],'banks':[],'bankReceipts':[]},
          'ledger-history':{'rows':[row] if b.get('provider','') in ('','nagad') else [],'next':None},
          'ledger-list':{'orders':[row],'providers':[provider],'audit':[],'summary':{}},
          'ledger-mobile-packs':{'config':[],'channels':[provider],'orders':[]},'ledger-support-list':{'tickets':[]},'requests':{'rows':[]},
          'ledger-manual-list':{'credits':[]},'ledger-manual-users':{'users':[{'uid':uid,'created':1760000000000,'name':'Fixture','phone':'••••0001','email':'f•••@example.test','referral':'ABC123DEF456','support_code':'12345678'}],'next':None},'ledger-user-history':{'rows':[{'id':'fixture-order','uid':uid,'kind':'deposit','amount':5000,'status':'pending','created':1760000000000}],'next':None,'names':[]},'ledger-bill-list':{'categories':[],'billers':[],'orders':[]},
          'team-list':{'members':[],'capacity':5}}.get(a,{})
    if a=='ledger-manual-balance':
     assert b['uid'] in ('12345678',uid)
     data={'uid':uid,'name':'Fixture','supportCode':'12345678','balance':90000}
    if a=='ledger-manual-create':
     credit_requests.append(b)
     data={'id':'fixture-credit','status':'pending'}
    if a=='calc-lock':data={'ok':True}
    if a=='calc-unlock':data={'state':'unlocked','unlockUntil':int(time.time()*1000)+120000} if b.get('code')=='573921' else {'state':'none'}
    if a in ('calc-keepalive','calc-reload'):data={'unlockUntil':int(time.time()*1000)+120000}
    route.fulfill(status=200,json=data)
   page.route('**/app/control',api)
   page.route('https://challenges.cloudflare.com/**',lambda r:r.abort())
   page.goto(base+'/test-admin-'+lang+'.html')
   page.locator('#calc-shell').wait_for(state='visible')
   page.locator('[data-num="9"]').click()
   page.locator('[data-act="sqrt"]').click()
   assert page.locator('#calc-val').inner_text()=='3'
   page.locator('#calc-clear').click()
   page.locator('[data-num="0"]').click()
   page.locator('[data-act="cos"]').click()
   assert page.locator('#calc-val').inner_text()=='1'
   page.locator('#calc-clear').click()
   for digit in '573921':page.locator('[data-num="'+digit+'"]').click()
   page.locator('#panel').wait_for(state='visible')
   page.locator('[data-admin-nav="mobile-pack-admin"]').click()
   page.locator('#mobile-pack-admin-config article').last.wait_for(state='visible')
   assert page.locator('#mobile-pack-admin-config article').count()==9
   assert row['destination'] in page.locator('#mobile-pack-admin-config select').first.inner_text()
   page.locator('#admin-dialog-close').click()
   assert not page.locator('#mobile-pack-admin').is_visible()
   page.locator('#arb-list .arb-card').first.wait_for(state='visible')
   assert page.locator('#admin-support-section').is_visible()
   assert page.locator('#arb-list img[src="/images/nagad.png"]').count()==1
   assert row['destination'] in page.locator('#arb-list').inner_text()
   for width in (320,360,390,768,1280):
    page.set_viewport_size({'width':width,'height':780})
    assert page.evaluate('document.documentElement.scrollWidth')==width,(lang,width,'overflow')
    links=page.locator('.admin-nav-grid a')
    assert links.count()==16
    for link in links.all():
     box=link.bounding_box()
     assert box and box['x']>=0 and box['x']+box['width']<=width+1,(lang,width)
    if width<=390:
     # Layout coordinates exclude the intentional 1px hover/focus transform.
     # Snapshot all three in one browser evaluation to avoid font/reflow races.
     positions=links.evaluate_all("els=>els.slice(0,3).map(e=>({top:e.offsetTop,left:e.offsetLeft}))")
     assert positions[0]['top']==positions[1]['top'] and positions[1]['left']>positions[0]['left'] and positions[2]['top']>positions[0]['top'],(lang,width,positions)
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
    if target=='user-directory-admin':
     page.locator('#user-directory-rows button').first.wait_for()
     assert uid in page.locator('#user-directory-rows').inner_text()
     assert '12345678' in page.locator('#user-directory-rows').inner_text()
     assert 'ABC123DEF456' in page.locator('#user-directory-rows').inner_text()
     page.locator('#user-directory-rows button[aria-label="'+('রেফারেল কোড কপি' if lang=='bn' else 'Copy referral code')+'"]').click()
     assert page.evaluate('navigator.clipboard.readText()')=='ABC123DEF456'
     page.locator('#user-directory-rows button').filter(has_text=__import__('re').compile('হিস্ট্রি|History')).click()
     page.locator('#user-history-rows tr').first.wait_for()
     assert page.locator('#user-history-uid').input_value()==uid
    if target=='manual-credit-admin':
     page.locator('#manual-balance-check-form input').fill('12345678')
     page.locator('#manual-customer-details').wait_for(state='visible')
     assert 'Fixture' in page.locator('#manual-balance-result').inner_text()
     assert page.locator('#manual-customer-history p').count()==1
     page.locator('#manual-credit-form input[name="amount"]').fill('1000')
     assert '1,900.00' in page.locator('#manual-credit-preview').inner_text() if lang=='en' else '১,৯০০.০০' in page.locator('#manual-credit-preview').inner_text()
     page.locator('#manual-credit-form button[type="submit"]').click()
     page.wait_for_function("document.querySelector('#manual-credit-status').textContent.includes('Credit request recorded') || document.querySelector('#manual-credit-status').textContent.includes('ক্রেডিট অনুরোধ তৈরি')")
     assert len(credit_requests)==1 and credit_requests[0]['amount']==100000 and credit_requests[0]['uid']==uid
     page.locator('#manual-balance-check-form input').fill('123')
     assert page.locator('#manual-customer-details').is_hidden()
    if target=='ledger-admin':
     assert page.locator('#admin-dialog-content #ledger-orders').count()==0
    if target=='user-history-admin':
     page.locator('#user-history-rows tr').first.wait_for()
    page.locator('#admin-dialog-close').click()
    assert page.locator('#admin-section-dialog').is_hidden(),target
   page.locator('#admin-clear-cache').click()
   page.wait_for_function("document.querySelector('#status').textContent.includes('Cache cleared') || document.querySelector('#status').textContent.includes('ক্যাশ পরিষ্কার হয়েছে')")
   page.reload()
   page.locator('#panel').wait_for(state='visible')
   assert page.locator('#calc-shell').is_hidden()
   page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide'))")
   page.locator('#calc-shell').wait_for(state='visible')
   assert page.locator('#panel').is_hidden()
   for width,height in ((320,568),(360,640),(390,844),(844,390),(768,1024)):
    page.set_viewport_size({'width':width,'height':height})
    assert page.locator('#calc-grid button').count()==25
    shell=page.locator('#calc-shell').bounding_box()
    chassis=page.locator('.calc-chassis').bounding_box()
    assert shell and chassis and abs(chassis['y']-shell['y'])<=1,(width,height,chassis,shell)
    assert abs(chassis['height']-shell['height'])<=1,(width,height,chassis,shell)
    if width<=800:assert abs(chassis['width']-width)<=1,(width,height,chassis)
    assert page.locator('#calc-grid .k').first.evaluate("el=>getComputedStyle(el).boxShadow")!='none'
    assert page.locator('#calc-grid .k').first.evaluate("el=>getComputedStyle(el).backgroundImage").startswith('linear-gradient')
    for key in page.locator('#calc-grid button').all():
     box=key.bounding_box()
     assert box and box['x']>=0 and box['x']+box['width']<=width+1 and box['width']>=36 and box['y']>=0 and box['y']+box['height']<=height-1,(width,height,box)
   page.set_viewport_size({'width':360,'height':780})
   if os.getenv('GP_CALC_SHOT') and lang=='bn':page.screenshot(path=os.getenv('GP_CALC_SHOT'))
   for digit in '573921':page.locator('[data-num="'+digit+'"]').click()
   page.locator('#panel').wait_for(state='visible')
   page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide'))")
   page.locator('#calc-shell').wait_for(state='visible')
   for digit in '12345':page.locator('[data-num="'+digit+'"]').click()
   assert page.locator('#passcode-modal').is_hidden()
   assert page.locator('#panel').is_hidden()
   assert page.locator('#switch-admin').count()==0
   assert not errors,errors
   ctx.close()
   authenticated=False
   fresh=browser.new_context(viewport={'width':360,'height':780},service_workers='block')
   first=fresh.new_page()
   first.route('**/app/control',api)
   first.route('https://challenges.cloudflare.com/**',lambda r:r.abort())
   first.goto(base+'/test-admin-'+lang+'.html')
   first.locator('#passcode-modal').wait_for(state='visible')
   first.locator('#open-signup').click()
   first.locator('#setup-modal').wait_for(state='visible')
   assert first.locator('#setup-form input[name="phone"]').is_visible()
   assert first.locator('#setup-form input[name="token"]').is_visible()
   assert first.locator('#panel').is_hidden()
   fresh.close()
  browser.close()
 print('Admin bilingual mobile/tablet/desktop, navigation, provider icons, filters and calculator exit lock passed')
finally:server.shutdown()
