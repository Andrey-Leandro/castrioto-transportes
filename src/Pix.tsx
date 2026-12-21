import { useState, useMemo } from "react";
import { api, cash } from "./common";
import { needsPix, pixKey, pixPayload } from "./trip.mjs";
import QRCode from "./vendor/qr.mjs";
function Matrix({ code }) {
  const { path, size } = useMemo(() => {
    const qr = new QRCode(0, 0);
    qr.addData(code);
    qr.make();
    const n = qr.getModuleCount();
    let path = "";
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (qr.isDark(i, j)) path += "M" + (j + 4) + " " + (i + 4) + "h1v1h-1z";
    return { path, size: n + 8 };
  }, [code]);
  return (
    <svg
      className="qr"
      role="img"
      aria-label="QR Code Pix"
      viewBox={"0 0 " + size + " " + size}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  );
}
export function Pix({ r, token }) {
  const [msg, set] = useState(""),
    [busy, wait] = useState(false),
    [sent, done] = useState(false);
  if (!r.pix_required) return null;
  if (r.status === "cancelled")
    return r.pix_confirmed_at || r.pix_reported_at ? (
      <p>
        Se houve pagamento, combine a devolução com Mateus. O estorno não é
        automático.
      </p>
    ) : null;
  if (r.pix_confirmed_at)
    return (
      <p className="paid">
        ✓ Pix confirmado por Mateus · {cash(r.final_price)}
      </p>
    );
  if (!needsPix(r)) return null;
  if (!(r.final_price > 0))
    return <p>Aguarde Mateus definir o valor antes de pagar.</p>;
  const code = pixPayload(r.id, r.final_price);
  async function copy(v) {
    try {
      await navigator.clipboard.writeText(v);
      set("Copiado.");
    } catch {
      set("Selecione e copie o código abaixo.");
    }
  }
  async function report() {
    wait(true);
    try {
      await api({ op: "reportPix", token, amount: r.final_price });
      done(true);
      set("");
    } catch (e: any) {
      set(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="pix">
      <small>PIX ANTECIPADO</small>
      <h2>{cash(r.final_price)}</h2>
      {sent || r.pix_reported_at ? (
        <p>
          Pagamento informado. Aguarde Mateus conferir o extrato. Não pague
          novamente.
        </p>
      ) : (
        <>
          <p>Confira o nome do recebedor e o valor no banco antes de pagar.</p>
          <button onClick={() => copy(code)}>Copiar Pix Copia e Cola</button>
          <details>
            <summary>QR Code e chave Pix</summary>
            <Matrix code={code} />
            <p>{pixKey}</p>
            <button className="outline" onClick={() => copy(pixKey)}>
              Copiar chave
            </button>
          </details>
          <button className="outline" disabled={busy} onClick={report}>
            Já paguei
          </button>
        </>
      )}
      <small role="status">{msg}</small>
      {msg.startsWith("Selecione") && <textarea readOnly value={code} />}
    </section>
  );
}
export function VerifyPix({ r, act, run, busy }) {
  if (!r.pix_required) return null;
  if (r.pix_confirmed_at)
    return (
      <p className="paid">
        {r.status === "cancelled"
          ? "Pix de corrida cancelada · confira a devolução"
          : "✓ Pix confirmado"}{" "}
        · {cash(r.final_price)}
      </p>
    );
  if (!needsPix(r)) return null;
  return (
    <div className="verify">
      <b>
        {r.pix_reported_at ? "Cliente informou o pagamento" : "Pix antecipado"}{" "}
        · {cash(r.final_price)}
      </b>
      <button disabled={busy} onClick={() => run(() => act(r, "pix"))}>
        {r.final_price > 0 ? "Conferir recebimento" : "Definir valor do Pix"}
      </button>
    </div>
  );
}
