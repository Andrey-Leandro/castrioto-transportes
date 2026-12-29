from playwright.sync_api import sync_playwright, expect
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox"])
 for width in [360,412]:
  p=b.new_page(viewport={"width":width,"height":850})
  p.on("pageerror",lambda e: print("PAGE ERROR",e))
  orders=[]
  def route(r):
   if "openstreetmap" in r.request.url: return r.abort()
   if not r.request.url.endswith("/api"): return r.continue_()
   x=r.request.post_data_json
   if x["op"]=="info": return r.fulfill(json={"apiVersion":"3.4.0","online":False,"driver":{},"settings":{"payment_methods":["cash"]}})
   if x["op"]=="search": return r.fulfill(json=[])
   if x["op"]=="order":
    orders.append(x)
    return r.fulfill(json={"id":"test","status":"pending"})
   if x["op"]=="track": return r.fulfill(json={"status":"pending","service":"Corrida","payment_method":"cash","origin_address":"Rua A","destination_address":"Rua B","ride_type":"scheduled","scheduled_at":"2099-01-01T15:00:00Z"})
   return r.fulfill(json={})
  p.route("**/*",route)
  p.goto("http://127.0.0.1:5182/")
  expect(p.get_by_text("Somente agendamento")).to_be_visible()
  assert p.locator('a[href="#motorista"]').count()==0
  assert p.locator('a[href="#tarifas"]').count()==0
  p.get_by_role("combobox",name="Embarque").fill("Rua Origem, Jandira")
  p.get_by_role("textbox",name="Número do embarque").fill("123")
  p.get_by_role("combobox",name="Destino").fill("Rua Destino, Barueri")
  p.get_by_role("textbox",name="Número do destino").fill("456")
  p.get_by_role("button",name="Escolher horário").click()
  p.get_by_role("button",name="Continuar").click(timeout=10000)
  p.get_by_label("Nome",exact=True).fill("Teste")
  p.get_by_label("WhatsApp com DDD").fill("11999999999")
  p.get_by_role("button",name="Solicitar agendamento").click()
  expect(p.get_by_text("Informe um CPF válido.")).to_be_visible()
  p.get_by_label("CPF (obrigatório)").fill("52998224725")
  p.get_by_role("button",name="Solicitar agendamento").click()
  p.wait_for_timeout(300)
  assert len(orders)==1
  assert orders[0]["from"].endswith("Nº 123")
  assert orders[0]["to"].endswith("Nº 456")
  assert orders[0]["cpf"]=="52998224725"
  print(width,"OK: admin invisível, CPF obrigatório, números salvos, sem tarifa pública")
  p.close()
 b.close()
