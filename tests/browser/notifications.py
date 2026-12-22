import os
from playwright.sync_api import sync_playwright,expect
import time,json
with sync_playwright() as pw:
 pass
 for width in [360,412]:
  context=pw.chromium.launch_persistent_context('',executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox'],viewport={'width':width,'height':820},permissions=['notifications'])
  p=context.pages[0];context.grant_permissions(['notifications'],origin='http://127.0.0.1:5182')
  p.set_default_timeout(6500)
  errors=[];events=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.add_init_script("""if(location.protocol==='http:'){
 localStorage.setItem("sb-mock-auth-token",JSON.stringify({access_token:"mock",token_type:"bearer",expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:"mock",user:{id:"u"}}))
 Object.defineProperty(Notification,'permission',{get:()=>localStorage.perm||'default'})
 Notification.requestPermission=async()=>{localStorage.count=String(Number(localStorage.count||0)+1);return localStorage.perm='granted'}
 navigator.geolocation.getCurrentPosition=ok=>ok({coords:{latitude:-23.5,longitude:-46.8,accuracy:4}})
 const sub={endpoint:'https://fcm.googleapis.com/fcm/send/test',options:{},toJSON(){return {endpoint:this.endpoint,keys:{auth:'fake',p256dh:'fake'}}}}
 PushManager.prototype.getSubscription=async()=>localStorage.sub?sub:null
 PushManager.prototype.subscribe=async()=>{localStorage.sub='1';return sub}
 }""")
  def route(r):
   url=r.request.url
   if 'openstreetmap' in url:return r.abort()
   if 'supabase.co' in url:
    return r.fulfill(json=[{'display_name':'Mateus','id':'d','status':'offline'}] if 'drivers?' in url else [])
   if url.endswith('/api'):
    x=r.request.post_data_json;op=x['op'];events.append(op)
    return r.fulfill(json={'apiVersion':'3.3.0','settings':{'payment_methods':['pix']},'fares':[],'driver':{},'key':'YWJj','ok':True})
   return r.continue_()
  p.route('**/*',route)
  p.goto("http://127.0.0.1:5182/#motorista")
  btn=lambda n:p.get_by_role('button',name=n,exact=True)
  try:
   print(p.evaluate('Notification.permission'),flush=True)
   p.get_by_role('switch').click()
   p.get_by_text("Alertas ativos",exact=True).wait_for()
   p.reload()
   p.get_by_text("Alertas ativos",exact=True).wait_for()
   assert events.count('subscribe')>=2
   assert p.evaluate("localStorage.count")== '1'
   assert p.locator('a[download]').count()==0
   p.get_by_text('Som e notificações',exact=True).click()
   btn('Testar em 10 s').click()
   cdp=p.context.new_cdp_session(p)
   regs=[]
   cdp.on("ServiceWorker.workerRegistrationUpdated",lambda e:regs.extend(e['registrations']))
   cdp.send("ServiceWorker.enable")
   p.wait_for_timeout(300)
   print(regs,flush=True)
   if False:
    tab=p.context.new_page()
    tab.bring_to_front()
    cdp.send("ServiceWorker.deliverPushMessage",dict(origin="http://127.0.0.1:5182",registrationId=regs[-1]['registrationId'],data=json.dumps(dict(test=True,text='Teste',urgent=True,expires=int(time.time()*1000)+60000,url='#motorista'))))
    p.wait_for_timeout(900)
    p.bring_to_front()
    tab.close()
    p.wait_for_function("async()=>!!await caches.match('/push-test-receipt')")
    print('Push simulado recebido pelo service worker',flush=True)
   btn('Desativar alertas deste aparelho').click()
   btn('Ativar alertas').wait_for()
   n=events.count('subscribe')
   p.reload()
   btn('Ativar alertas').wait_for()
   assert events.count('subscribe')==n and 'disablePush' in events
   assert not errors,errors
   print(width,'OK',events,flush=True)
  except:
   print(events,errors,p.locator('body').inner_text()[:850]);raise
  p.context.close()
