"""Responsive browser UI test using disposable fixture data. No production calls."""
import base64, json, os, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.getcwd(),'dist','client')
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=ROOT))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}'
ME='7a1d4989-4da8-4d0c-9ab5-9e3c47878699'
OTHER='7a1d4989-4da8-4d0c-9ab5-9e3c47878698'
RASTER='data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoEAAQAAUAmJaQAA3AA/vz0AAA='
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('GP_TEST_CHROME'),headless=True,args=['--no-sandbox'])
  for lang in ('bn','en'):
   ctx=browser.new_context(viewport={'width':320,'height':780},is_mobile=True,has_touch=True)
   p=ctx.new_page();errors=[];sent=[];display={};notice={'unread':True,'locked':False,'passkeys':0};history_rows=[];notice_id='38063bba-e10d-4e2b-8bd2-0e49973cc599'
   p.on('pageerror',lambda e:errors.append(str(e)))
   def api(route):
    b=route.request.post_data_json;a=b['action']
    if notice['locked'] and a in ('wallet-state','wallet-notice-status','wallet-manual-history'):
     route.fulfill(status=423,json={'code':'pin_locked','pinIsSixDigit':True,'passkeyCount':notice['passkeys'],'profile':{'name':'Local account'}});return
    data={
     'wallet-state':{'id':ME,'balance':100000,'reserved':0,'orders':[],'incoming':[],'providers':[{'id':'bkash-1','provider':'bkash','destination':'01700000001','account_type':'agent','enabled':True},{'id':'nagad-1','provider':'nagad','destination':'01700000002','account_type':'personal','enabled':True},{'id':'nagad-v','provider':'nagad','destination':'9856000000000000','account_type':'personal','enabled':True}]},
     'wallet-profile':{'profile':{'name':'Local account','phone':'01700000000','phone_verified':1},'recoveryEmail':None},
     'wallet-customization':{'display':display or None},
     'wallet-banners':{'banners':[{'slot':i,'title':f'Banner {i}','image':RASTER} for i in range(1,11)]},
     'wallet-history':{'rows':history_rows,'total':len(history_rows),'completed':0,'next':None},
     'wallet-manual-history':{'credits':[],'messages':[{'id':notice_id,'message':'Fixture: approved gift credit record','created':1760000000000}]},
     'wallet-notice-status':{'unread':notice['unread']},
     'wallet-recipient':{'recipient':{'id':OTHER,'name':'Verified recipient','phoneVerified':True}},
    }.get(a,{})
    if a=='wallet-notice-read':
     assert b['ids']==[notice_id];notice['unread']=False;data={'unread':False}
    if a=='wallet-display-save':
     # Mirror the server: an omitted avatar keeps the previously saved photo.
     display.update(display_name=b['name'],avatar=b['avatar'] if 'avatar' in b else display.get('avatar'))
     data={'display':dict(display)}
    if a=='wallet-order':
     sent.append(b)
     data={'id':ME,'status':'completed','receipt':{'id':ME,'kind':'internal','status':'completed','provider':'globalpay','destination':OTHER,'amount':10000,'created':1760000000000}}
    route.fulfill(status=200,content_type='application/json',body=json.dumps(data))
   p.route('**/app/control',api)
   # Screenshot regression: six bottom actions must remain visible at every small
   # viewport, QR must be horizontally centered, and Live Support stays in the
   # footer without changing the wallet-home 4x2 service grid.
   p.goto(BASE+'/test-home-'+lang+'.html')
   home_nav=p.locator('.wallet-home-bottom-nav')
   home_nav.wait_for(state='visible')
   assert p.locator('.gp-service:visible').count()==8
   assert home_nav.locator('.wallet-home-nav-left > *').count()==2
   assert home_nav.locator('.wallet-home-nav-right > *').count()==2
   assert home_nav.locator('a,button').count()==5
   assert home_nav.locator('a.wallet-home-nav-support[href*="mode=support"]').count()==1
   assert home_nav.locator('#all').count()==1
   for width in (320,360,390,430,768):
    p.set_viewport_size({'width':width,'height':780})
    nav_box=home_nav.bounding_box()
    qr_box=home_nav.locator('#all').bounding_box()
    assert nav_box and qr_box and abs((qr_box['x']+qr_box['width']/2)-(nav_box['x']+nav_box['width']/2))<2,(lang,width,'QR offset')
    for item in home_nav.locator('a,button').all():
     rect=item.bounding_box()
     assert rect is not None and rect['x']>=nav_box['x']-1 and rect['x']+rect['width']<=nav_box['x']+nav_box['width']+1,(lang,width,item.inner_text(),'footer overflow')
    assert p.evaluate('document.documentElement.scrollWidth')==width,(lang,width,'home overflow')
   p.set_viewport_size({'width':320,'height':780})
   p.locator('#home-profile-open').click()
   drawer=p.locator('#wallet-profile-drawer')
   drawer.wait_for(state='visible')
   p.wait_for_function("Math.abs(document.querySelector('#wallet-profile-drawer').getBoundingClientRect().left)<1")
   assert drawer.locator('[data-profile-route="settings"]').get_attribute('href').endswith('section=settings')
   assert drawer.locator('.gp-profile-drawer-links').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==1
   p.locator('#gp-profile-drawer-close').click()
   assert drawer.is_hidden()
   p.locator('#balance').click()
   p.wait_for_function("document.querySelector('#balance').getAttribute('aria-pressed')==='true'")
   assert p.locator('#balance span').evaluate("e=>getComputedStyle(e).color")=='rgb(20, 20, 20)'
   p.locator('#balance').click()
   offer=home_nav.locator('[data-open="gift"]')
   offer.locator('[data-wallet-notice-badge]').wait_for(state='visible')
   offer.click()
   p.locator('#home-wallet-notice-list').get_by_text('Fixture: approved gift credit record').wait_for()
   assert p.locator('#home-wallet-notice-list svg').count()==1
   offer.locator('[data-wallet-notice-badge]').wait_for(state='hidden')
   p.locator('#home-wallet-notice-close').click()
   assert p.locator('#home-wallet-notices').is_hidden()
   notice['unread']=True
   # Signed-in /app/wallet/ without an action now returns to the single unified home (/app/); open the dashboard on a service view.
   p.goto(BASE+'/test-wallet-'+lang+'.html?mode=deposit')
   p.locator('#wallet-panel').wait_for(state='visible')
   p.wait_for_function("document.querySelector('#header-name').textContent==='Local account'")
   # Both Nagad recipients must appear independently; selection controls the exact
   # 16-digit wallet value without numeric conversion or horizontal overflow.
   p.locator('#order').wait_for(state='visible')
   p.locator('#provider').select_option('nagad')
   p.locator('#deposit-number-list .gp-deposit-number-select').nth(1).wait_for(state='visible')
   assert p.locator('#deposit-number-list .gp-deposit-number-select').count()==2
   assert p.locator('#deposit-number-list .gp-deposit-number-copy').count()==2
   p.locator('#deposit-number-list .gp-deposit-number-select').nth(1).click()
   assert p.input_value('#payment-number')=='9856000000000000'
   assert p.locator('#deposit-number-list .gp-deposit-number-row').nth(1).get_attribute('aria-current')=='true'
   assert p.locator('.gp-tx-header img').get_attribute('src')=='/images/global-pay-nav.svg'
   p.locator('#order input[name="amount"]').fill('1000')
   assert '9856000000000000' in p.locator('#tx-summary-recipient').inner_text()
   assert '1,000.00' in p.locator('#tx-summary-amount').inner_text() or '১,০০০.০০' in p.locator('#tx-summary-amount').inner_text()
   pad=p.locator('[data-tx-keypad="order-tx-pin"]')
   assert pad.locator('button').count()==12
   pin=p.locator('#order-tx-pin')
   assert pin.get_attribute('type')=='password'
   for digit in '123456':pad.locator('[data-tx-key="'+digit+'"]').click()
   assert pin.input_value()=='123456' and not sent
   pad.locator('[data-tx-key="delete"]').click()
   assert pin.input_value()=='12345' and not sent
   pin.fill('')

   for mobile_width in (320,360,390):
    p.set_viewport_size({'width':mobile_width,'height':780})
    assert p.evaluate('document.documentElement.scrollWidth')==mobile_width
   p.set_viewport_size({'width':320,'height':780})
   assert p.locator('#profile-view').is_hidden()
   # Since 21a3588 the signed-in wallet header is permanently pink (#e2136e); controls remain adjacent.
   assert p.locator('#dashboard-identity').evaluate("e=>getComputedStyle(e).backgroundImage")=='none'
   assert p.locator('#dashboard-identity').evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(226, 19, 110)'
   assert p.locator('#balance-toggle').evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(255, 255, 255)'
   assert p.locator('#open-profile').bounding_box()['x'] < p.locator('#header-name').bounding_box()['x']
   assert p.locator('#header-name').bounding_box()['y'] < p.locator('#balance-toggle').bounding_box()['y']

   p.locator('#balance-toggle').click()
   # Balance reveal shows a short loading state (~380 ms) before aria-pressed becomes true.
   p.wait_for_function("document.querySelector('#balance-toggle').getAttribute('aria-pressed')==='true'",timeout=5000)
   assert p.locator('#balance-toggle').get_attribute('aria-pressed')=='true'
   assert '1,000.00' in p.locator('#available').inner_text() or '১,০০০.০০' in p.locator('#available').inner_text()
   assert p.locator('#dashboard-home').is_visible() and p.locator('#profile-view').is_hidden()
   assert p.locator('#balance-toggle').inner_text().count('৳')==1
   p.wait_for_function("document.querySelector('#balance-toggle').getAttribute('aria-pressed')==='false'",timeout=7500)
   assert '000' not in p.locator('#available').inner_text() and '০০০' not in p.locator('#available').inner_text()
   p.locator('#balance-toggle').click()
   p.locator('#balance-toggle').click()
   assert p.locator('#balance-toggle').get_attribute('aria-pressed')=='false'
   p.locator('#open-profile').click()
   p.locator('#wallet-profile-drawer [data-profile-route="profile"]').click()
   assert p.locator('#profile-view').is_visible() and p.locator('#dashboard-identity').is_hidden()
   p.locator('#profile-settings-open').click()
   p.locator('#wallet-settings-dialog').wait_for(state='visible')
   assert p.locator('#wallet-settings-dialog details[id^=settings-] > summary > svg').count()==5
   assert p.locator('#profile-settings-open svg').count()==1
   p.locator('#settings-biometric summary').click()
   assert p.locator('#passkey-card').is_visible()
   p.locator('#wallet-settings-close').click()
   assert p.locator('#wallet-settings-dialog').is_hidden()
   p.locator('#edit-profile').click()
   assert p.locator('#profile-edit-form [name=name]').input_value()=='Local account'
   # The cancel button is hidden in the current profile editor; only click it when shown.
   if p.locator('#cancel-edit').is_visible():
    p.locator('#cancel-edit').click()
   png=p.evaluate("()=>{const c=document.createElement('canvas');c.width=48;c.height=48;c.getContext('2d').fillRect(0,0,48,48);return c.toDataURL().split(',')[1]}")
   with p.expect_file_chooser() as choose:
    p.locator('#edit-avatar').click()
   choose.value.set_files({'name':'photo.png','mimeType':'image/png','buffer':base64.b64decode(png)})
   p.locator('#edit-profile').click()
   p.fill('#profile-edit-form [name=name]','Test user with a deliberately long display name for mobile layout')
   p.locator('#profile-edit-form button[type=submit]').click()
   p.wait_for_function("document.querySelector('#header-name').textContent.startsWith('Test user')")
   assert display['avatar'].startswith(('data:image/webp;base64,','data:image/jpeg;base64,'))  # profile photo upload now saves JPEG
   assert p.locator('#header-avatar').get_attribute('src')==display['avatar']
   p.goto(BASE+'/test-wallet-'+lang+'.html?mode=deposit');p.locator('#wallet-panel').wait_for(state='visible')
   for width in (320,390,768,1280):
    p.set_viewport_size({'width':width,'height':780})
    assert p.locator('#dashboard-identity').bounding_box()['height']<=100
    assert p.locator('#balance-toggle').bounding_box()['width']<=180
    assert p.evaluate('document.documentElement.scrollWidth')==width
   p.set_viewport_size({'width':320,'height':780})
   p.locator('#header-name').click()
   assert p.locator('#profile-view').is_visible()
   # Theme controls were removed (wallet is light-only since b7873c3); skip when absent.
   if p.locator('#wallet-theme').count():
    p.locator('#wallet-theme').select_option('dark')
   p.goto(BASE+'/test-wallet-'+lang+'.html?mode=deposit');p.locator('#wallet-panel').wait_for(state='visible')
   assert p.locator('#dashboard-identity').evaluate("e=>getComputedStyle(e).backgroundImage")=='none'
   assert p.locator('#dashboard-identity').evaluate("e=>getComputedStyle(e).backgroundColor")!='rgb(255, 255, 255)'
   p.locator('#open-profile').click()
   p.locator('#wallet-profile-drawer [data-profile-route="profile"]').click()
   if p.locator('#wallet-theme').count():
    p.locator('#wallet-theme').select_option('light')
   p.goto(BASE+'/test-wallet-'+lang+'.html?mode=deposit');p.locator('#wallet-panel').wait_for(state='visible')
   assert p.locator('#balance-toggle').get_attribute('aria-pressed')=='false'
   assert p.locator('.dash-nav button').count()==5
   assert p.locator('.dash-nav button').nth(2).get_attribute('id')=='open-qr'
   assert p.locator('.dash-nav button').nth(4).get_attribute('id')=='open-wallet-support-nav'
   assert p.locator('.dash-nav [data-view=profile]').count()==0
   assert abs(p.locator('#open-qr').bounding_box()['x']+p.locator('#open-qr').bounding_box()['width']/2-160)<2

   p.locator('#banner-dots button').nth(9).wait_for()
   assert p.locator('#banner-dots button').count()==10
   first=p.locator('#banner-dots [aria-current=true]').inner_text()
   p.wait_for_timeout(3200)
   assert p.locator('#banner-dots [aria-current=true]').inner_text()!=first
   p.locator('[data-mode=deposit]').click()
   assert 'Agent' in p.locator('#provider-type').inner_text()
   p.select_option('#provider','nagad')
   assert p.locator('#payment-number').input_value()=='01700000002'
   assert 'Personal' in p.locator('#provider-type').inner_text()
   p.locator('#open-qr').click()
   p.locator('#qr-dialog').wait_for(state='visible')
   # Since 65d6e08 the QR dialog only has Scan QR and My QR panels (paste/verify removed).
   p.locator('#qr-mine-tab').click()
   p.locator('#my-qr').wait_for(state='visible')
   p.wait_for_function("document.querySelector('#my-qr').width===document.querySelector('#my-qr').height && document.querySelector('#my-qr').width>100")
   assert p.locator('#qr-mine-panel').is_visible() and not sent
   p.locator('#qr-close').click()
   p.locator('#qr-dialog').wait_for(state='hidden')
   p.locator('[data-view="offers"]').click()
   p.locator('#manual-wallet-messages').wait_for(state='visible')
   p.locator('#manual-wallet-message-list').get_by_text('Fixture: approved gift credit record').wait_for()
   assert p.locator('#manual-wallet-message-list svg').count()==1
   p.locator('#manual-wallet-message-close').click()
   assert p.locator('#manual-wallet-messages').is_hidden()
   for width in (320,390,768,1280):
    p.set_viewport_size({'width':width,'height':800})
    assert p.evaluate('document.documentElement.scrollWidth')==width, (lang,width)
   history_rows.append({'id':'fixture-pending','kind':'deposit','provider':'nagad','destination':'01700000002','amount':100000,'status':'pending','created':int(__import__('time').time()*1000)-5000})
   p.locator('[data-view="history"]').click()
   elapsed=p.locator('.gp-tx-elapsed').first
   elapsed.wait_for(state='visible')
   assert 'Time since submission' in elapsed.inner_text() if lang=='en' else 'জমার পর সময়' in elapsed.inner_text()
   assert 'Pending verification' in p.locator('#wallet-history').inner_text() if lang=='en' else 'যাচাইয়ের অপেক্ষায়' in p.locator('#wallet-history').inner_text()
   p.goto(BASE+'/test-wallet-'+lang+'.html?mode=profile&section=settings')
   p.locator('#wallet-settings-dialog').wait_for(state='visible')
   assert p.locator('#settings-biometric summary').is_visible()
   p.locator('#wallet-settings-close').click()
   notice['locked']=True
   p.goto(BASE+'/test-home-'+lang+'.html')
   p.locator('.wallet-home-bottom-nav [data-open="gift"]').click()
   p.locator('#home-wallet-notice-list a[href*="mode=offers"]').wait_for()
   assert p.locator('#home-wallet-notice-list .gp-notice-card').count()==0
   p.locator('#home-wallet-notice-close').click()
   p.goto(BASE+'/test-wallet-'+lang+'.html?mode=offers')
   p.locator('#pin-lock-overlay').wait_for(state='visible')
   assert p.locator('.pin-lock-brand').get_attribute('src')=='/images/global-pay-nav.svg'
   pin=p.locator('#pin-unlock-input')
   assert pin.get_attribute('type')=='password' and pin.get_attribute('inputmode')=='numeric'
   p.locator('#pin-lock-overlay [data-pin-boxes-toggle]').click()
   assert pin.get_attribute('type')=='text'
   p.locator('#pin-lock-overlay [data-pin-boxes-toggle]').click()
   assert pin.get_attribute('type')=='password'
   assert p.locator('#manual-wallet-messages').is_hidden()
   assert p.locator('#pin-lock-biometric-btn').is_hidden()
   # A cold-start locked session with a D1-registered passkey must show the
   # existing authenticated biometrics path first, without focusing the PIN.
   notice['passkeys']=1
   p.goto(BASE+'/test-wallet-'+lang+'.html?mode=offers')
   p.locator('#pin-lock-overlay').wait_for(state='visible')
   biometric=p.locator('#pin-lock-biometric-btn')
   assert biometric.is_visible()
   assert biometric.bounding_box()['y'] < p.locator('#pin-unlock-input').bounding_box()['y']
   assert p.evaluate("document.activeElement.id")!='pin-unlock-input'
   assert p.locator('#pin-unlock-input').is_visible()
   # No authenticator in this fixture: rejected verification cannot unlock.
   biometric.click()
   p.wait_for_function("document.querySelector('#pin-lock-error').textContent.length > 0")
   assert p.locator('#pin-lock-overlay').is_visible()
   assert p.locator('#pin-unlock-input').is_visible()
   assert p.locator('#wallet-panel').is_hidden()
   assert not errors,errors
   ctx.close()
   print(lang,'10 banners, provider type, My QR rendering and responsive widths passed')
  browser.close()
finally:
 server.shutdown()

# The production Admin update must also remain covered in the existing CI mobile run.
import runpy
runpy.run_path(os.path.join(os.path.dirname(__file__),'admin-mobile.py'),run_name='__main__')
