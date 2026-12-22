import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox'])
 for width in (360,412):
  p=b.new_page(viewport={'width':width,'height':850})
  errs=[];p.on('pageerror',lambda e: errs.append(str(e)))
  def rt(r):
   u=r.request.url
   if 'openstreetmap' in u:return r.abort()
   if u.endswith('/api'):
    return r.fulfill(json={'apiVersion':'3.3.0','online':True,'fares':[],'driver':{},'settings':{'payment_methods':['pix'],'pricing':{'price_per_km':2}}})
   return r.continue_()
  p.route('**/*',rt)
  p.goto('http://127.0.0.1:5182/')
  expect(p.get_by_role('combobox',name='Embarque')).to_be_visible()
  expect(p.get_by_role('combobox',name='Destino')).to_be_visible()
  assert p.get_by_role('combobox',name='Embarque').bounding_box()['y']<p.get_by_role('combobox',name='Destino').bounding_box()['y']
  assert p.locator('link[rel=icon]').get_attribute('href')=='/castrioto-v33-192.png'
  assert not errs,errs
  print(width,'OK embarque acima do destino, ícone novo',flush=True)
  p.close()
 b.close()
