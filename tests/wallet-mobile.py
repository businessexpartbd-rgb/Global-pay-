from playwright.sync_api import sync_playwright
import os,secrets
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu'])
 ctx=b.new_context(is_mobile=True,has_touch=True,viewport={'width':320,'height':780})
 p=ctx.new_page()
 p.set_default_timeout(20000)
 p.on('pageerror',lambda e:print('error',str(e)[:120]))
 p.on('console',lambda m: print(m.text[:170]) if m.type=='error' else None)
 url='http://localhost:8794/app/'
 p.goto(url)
 p.tap('.gp-extra[data-kind=game]')
 assert p.locator('#sheet').is_visible()
 p.goto(url+'console/')
 p.wait_for_url('**/console/')
 def dots():
  for i in '153789':p.tap('[data-dot="'+i+'"]')
  p.tap('#next')
 pw=secrets.token_hex(12)
 def login(setup):
  dots()
  p.fill('[name=email]','test@example.test')
  p.fill('[name=password]',pw)
  if setup:
   p.fill('[name=confirm]',pw)
   p.fill('[name=token]',os.environ['LOCAL_TEST_TOKEN'])
  p.tap('#submit')
  p.wait_for_selector('#panel')
 login(True)
 for lang in ['', '?lang=en']:
  p.goto(url+'console/'+lang)
  p.wait_for_selector('#panel')
  for width in (320,390,430,1280):
   p.set_viewport_size(dict(width=width,height=800))
   assert p.evaluate('document.documentElement.scrollWidth')==width
   print(width,p.inner_text('#panel h1'))
 print('SW',p.evaluate("async()=> (await navigator.serviceWorker.register('/app/console/sw.js')).scope"))
 q=b.new_page()
 q.goto(url+'?lang=en')
 ctx.set_offline(True)
 for kind in ['profile','deposit','withdraw','users']:
  if kind=="users": q.click("#more")
  q.click('[data-kind="'+kind+'"]')
  q.click('#simulate')
  q.get_by_text('Demo event recorded.').wait_for(timeout=5000)
  q.click('#gp-dialog-ok')
 ctx.set_offline(False)
 p.wait_for_selector('#rows article:nth-child(5)')
 print('sync',p.inner_text('#stats'))
 p.tap('#logout')
 p.wait_for_selector('#game')
 p.reload()
 login(False)
 print('sign in passed')
