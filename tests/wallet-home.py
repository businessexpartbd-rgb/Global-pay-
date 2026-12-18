"""Run against a local build, or set WALLET_URL for read-only UI checks."""
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-gpu'],
      proxy={'server':os.environ['HTTPS_PROXY']} if os.getenv('TEST_PROXY') else None)
    p=b.new_page(is_mobile=True,has_touch=True,ignore_https_errors=True,viewport={'width':390,'height':844})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(10000)
    url=os.getenv('WALLET_URL','http://localhost:8794/app/')
    for lang in ('','?lang=en'):
        assert p.goto(url+lang,timeout=60000).status==200
        p.wait_for_selector('.gp-service')
        assert p.locator('.gp-service:visible').count()==8
        for width in (320,360,390,430,768,1280):
            p.set_viewport_size({'width':width,'height':844})
            assert p.evaluate('document.documentElement.scrollWidth')==width
            assert p.locator('.brand img').evaluate('e=>e.naturalWidth>0')
            if width==390 and os.getenv("SHOT"):p.screenshot(path='/tmp/'+('en' if lang else 'bn')+'.png')
        p.set_viewport_size({'width':320,'height':720})
        p.tap('#balance')
        assert '৳' in p.inner_text('#balance span')
        p.tap('#more')
        assert p.locator('.gp-service:visible').count()==13  # savings now sits under Show more
        p.tap('#more')
        for kind in ['send','mobile','payment','bill']:
            p.tap('.gp-service[data-kind='+kind+']')
            if kind in ['send','mobile']:
                p.fill('#gp-phone','০১৭০০০০১২৩৪')
                p.tap('[data-provider='+('rocket' if kind=='send' else 'robi')+']')
                assert p.evaluate('sheet.scrollWidth<=sheet.clientWidth')
            p.fill('#value','500')
            p.tap('#simulate')
            assert '৳' in p.inner_text('#result')
            p.tap('#gp-dialog-ok')
        p.tap('nav [data-open=history]')
        assert p.locator('#log article').count()>=2
        p.tap('#close')
        p.tap('#all')
        p.tap('#list [data-open=withdraw]')
        assert p.is_visible('#value')
        p.tap('#close')
        p.tap('#edit')
        old=p.locator('#list [aria-pressed=true]').first.get_attribute('data-open')
        new=p.locator('#list [aria-pressed=false]').first.get_attribute('data-open')
        p.tap('#list [data-open='+old+']')
        assert p.is_disabled('#gp-dialog-ok')
        p.tap('#list [data-open='+new+']')
        p.tap('#gp-dialog-ok')
        assert p.is_visible('#quick [data-open='+new+']')
        p.tap('.dots button:last-child')
        p.wait_for_selector('.dots button:last-child[aria-pressed=true]')
        p.tap('.slide.gift')
        assert p.is_visible('#sheet')
        p.tap('#close')
        p.tap('.gp-extra[data-kind=game]')
        assert p.is_visible('#sheet') and '/console' not in p.url
        p.tap('#close')
        p.tap('nav a')
        print(p.title(),'passed',errors)
        assert not errors
    b.close()
