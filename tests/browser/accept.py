import os
from playwright.sync_api import sync_playwright, expect
import datetime,json,time
def iso(offset=0):
 return (datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(seconds=offset)).isoformat()
with sync_playwright() as pw:
 for case in ['blank','old_priced','stale','stale_retry','ok','second_rpc','reload','lost_response']:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox'])
  c=browser.new_context(viewport={'width':390,'height':844})
  p=c.new_page();p.set_default_timeout(8000)
  errors=[]; events=[];p.on('pageerror',lambda e:errors.append(str(e)))
  state={'id':'r','status':'pending','ride_type':'immediate','offer_until':iso(60),'created_at':iso(),'gps_checked_at':iso(-95 if case=='stale' else -10),'pickup_minutes':5,'origin_address':'Rua de teste','destination_address':'Destino teste','estimated_price':None if case in ['blank','old_priced'] else 35,'estimated_minutes':10,'distance_km':5,'pix_required':True,'payment_method':'pix','queued':False,'customer_name':'Teste'}
  p.add_init_script("""localStorage.setItem("sb-mock-auth-token",JSON.stringify({access_token:"mock",token_type:"bearer",expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:"mock",user:{id:"u"}})); navigator.geolocation.getCurrentPosition=ok=>ok({coords:{latitude:-23.5,longitude:-46.8,accuracy:5}});navigator.geolocation.watchPosition=()=>1;""")
  def rt(r):
   u=r.request.url
   if 'openstreetmap' in u:return r.abort()
   if 'supabase.co' in u:
    if '/rpc/' in u:
     act=r.request.post_data_json.get('p_action')
     if u.endswith('/update_driver_location'):events.append('gps')
     if act:
      events.append(act)
      if act=='accept':
       state.update(status='accepted',final_price=r.request.post_data_json.get('p_final_price'))
       if case=='lost_response':return r.fulfill(status=400,json={'message':'Resposta simulada perdida'})
      if act=='on_the_way':
       if case=='second_rpc':return r.fulfill(status=400,json={'message':'Falha simulada na segunda RPC','code':'P0001'})
       state['status']='on_the_way'
     return r.fulfill(json={'success':True})
    if 'drivers?' in u:return r.fulfill(json=[{'display_name':'Mateus','id':'d','status':'available' if state['status']=='pending' else 'busy'}])
    if 'settings?' in u and case=='old_priced':return r.fulfill(json=[{'key':'pricing','value':{'price_per_km':2}}])
    if 'rides?' in u:
     if case=='reload' and state['status']!='pending':return r.fulfill(status=400,json={'message':'Falha simulada de leitura','code':'42501'})
     return r.fulfill(json=[state])
    return r.fulfill(json=[])
   if u.endswith('/api'):
    x=r.request.post_data_json;op=x['op'];events.append(op)
    if op=='refresh' and case=='stale_retry' and events.count('refresh')==1:return r.fulfill(status=400,json={'error':'Atualize o GPS e tente novamente.'})
    return r.fulfill(json={'apiVersion':'3.3.0','settings':{'payment_methods':['pix']},'fares':[],'driver':{},'key':'YWJj','ok':True})
   return r.continue_()
  p.route('**/*',rt)
  p.goto('http://127.0.0.1:5182/#motorista')
  dialog=p.get_by_role('dialog',name='Nova corrida')
  if case=='old_priced':expect(dialog.get_by_label('Valor da corrida em reais')).to_have_value('10')
  dialog.get_by_role('button',name='Aceitar',exact=True).click()
  if case=='blank': expect(dialog.get_by_role('alert')).to_contain_text('Informe um valor válido'); assert 'refresh' not in events and 'accept' not in events
  if case in ['stale','stale_retry']: expect(p.get_by_role('button',name='Cheguei',exact=True)).to_be_visible();assert 'gps' in events and 'accept' in events;assert events.count('refresh')==(2 if case=='stale_retry' else 1)
  if case=='old_priced':expect(p.get_by_role('button',name='Cheguei',exact=True)).to_be_visible();assert state['final_price']==10
  if case=='lost_response':expect(p.get_by_role('button',name='Ir ao embarque')).to_be_visible();expect(p.get_by_role('alert')).to_contain_text('Corrida aceita.');assert state['status']=='accepted';assert not dialog.is_visible();p.wait_for_timeout(300);assert 'notify' in events
  if case=='ok': expect(p.get_by_role('button',name='Cheguei',exact=True)).to_be_visible(); assert 'accept' in events and 'on_the_way' in events
  if case=='second_rpc':expect(p.get_by_role('button',name='Ir ao embarque')).to_be_visible();expect(p.get_by_role('alert')).to_contain_text('Corrida aceita.');assert state['status']=='accepted';assert not dialog.is_visible();p.wait_for_timeout(300);assert 'notify' in events
  if case=='reload':expect(p.get_by_role('alert')).to_contain_text('Ainda não conseguimos atualizar a lista');assert state['status']=='on_the_way';assert not dialog.is_visible()
  assert not errors,errors
  print(case, 'PASS', state['status'], events, 'JS', errors,flush=True)
  browser.close()
