"""Disposable browser fixtures only; no live wallet or money."""
import os,threading
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=os.path.join(os.getcwd(),'dist','client')))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
uid='38063bba-e10d-4e2b-8bd2-0e49973cc598'
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('GP_TEST_CHROME'),headless=True,args=['--no-sandbox'])
  for lang in ('bn','en'):
   ctx=browser.new_context(viewport={'width':360,'height':780},service_workers='block')
   page=ctx.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def api(route):
    a=route.request.post_data_json['action']
    data={'wallet-state':{'id':uid,'balance':0,'orders':[],'incoming':[],'providers':[],'reserved':0},
          'wallet-profile':{'profile':{'name':'Test account','phone':'01700000001','phone_verified':1},'recoveryEmail':None},
          'wallet-customization':{'display':None},'wallet-banners':{'banners':[]},'wallet-history':{'rows':[],'total':0,'completed':0,'next':None},
          'wallet-manual-history':{'credits':[],'messages':[{'message':'Fixture: verified credit notice','created':1760000000000}]}}.get(a,{})
    route.fulfill(status=200,json=data)
   page.route('**/app/control',api)
   page.route('https://challenges.cloudflare.com/**',lambda r:r.abort())
   page.goto(base+'/test-wallet-'+lang+'.html?mode=offers')
   page.locator('#wallet-panel').wait_for(state='visible')
   page.locator('#manual-wallet-message-open').wait_for(state='visible')
   page.locator('#manual-wallet-message-open').click()
   page.locator('#manual-wallet-message-list').get_by_text('Fixture: verified credit notice').wait_for()
   assert page.locator('#manual-wallet-messages').is_visible()
   page.locator('#manual-wallet-message-close').click()
   assert page.locator('#manual-wallet-messages').is_hidden()
   assert not errors,errors
   ctx.close()
  browser.close()
 print('Bilingual signed-in Wallet Offers notification dialog passed.')
finally:server.shutdown()
