from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',headless=True,args=['--mute-audio'])
 page=b.new_page(viewport={'width':1180,'height':810})
 page.on("pageerror", lambda e:print('PAGE ERROR',e))
 page.goto(Path('Listen.html').resolve().as_uri())
 assert page.locator('.row').count()==60
 page.screenshot(path='build/desktop.png')
 page.select_option('#filter','boss')
 assert page.locator('.row').count()==3
 page.click('#toggle')
 page.wait_for_function('audio.currentTime > .2',timeout=5000)
 print(page.inner_text('#title'),page.evaluate('audio.duration'))
 page.click('#next')
 page.wait_for_function('audio.currentTime > .2',timeout=5000)
 print(page.inner_text('#title'))
 page.click('#toggle')
 page.set_viewport_size({'width':390,'height':732})
 page.screenshot(path='build/phone.png')
 page.fill('#query','sky')
 assert page.locator('.row').count()==1
 assert page.evaluate('document.documentElement.scrollWidth')<=390
 print(page.inner_text('#title'),page.evaluate('audio.paused'))
 b.close()
