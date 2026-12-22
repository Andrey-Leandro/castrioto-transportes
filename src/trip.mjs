export const pixKey = "teteucastrioto@gmail.com";
const field = (id, val) => id + String(val.length).padStart(2, "0") + val;
export function pixPayload(id, value) {
  const amount = Number(value);
  const ref = String(id).replaceAll("-", "").slice(0, 20).toUpperCase();
  if (
    !/^[A-F0-9]{20}$/.test(ref) ||
    !(amount > 0 && amount <= 99999999) ||
    Number(amount.toFixed(2)) !== amount
  )
    throw Error("Confira o valor do Pix");
  const data =
    "000201" +
    field("26", field("00", "br.gov.bcb.pix") + field("01", pixKey)) +
    "520400005303986" +
    field("54", amount.toFixed(2)) +
    "5802BR" +
    field("59", "MATEUS CASTRIOTO") +
    field("60", "BARUERI") +
    field("62", field("05", ref)) +
    "6304";
  let crc = 65535;
  for (const char of data) {
    crc ^= char.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++)
      crc = ((crc << 1) ^ (crc & 32768 ? 0x1021 : 0)) & 65535;
  }
  return data + crc.toString(16).toUpperCase().padStart(4, "0");
}
export function point(r, k) {
  const a = r?.[k + "_lng"],
    b = r?.[k + "_lat"];
  return a != null && b != null && Math.abs(a) <= 180 && Math.abs(b) <= 90
    ? [Number(a), Number(b)]
    : null;
}
export function waze(r, k) {
  const p = point(r, k);
  const query = p ? { ll: p[1] + "," + p[0] } : { q: r[k + "_address"] };
  return (
    "https://www.waze.com/ul?" +
    new URLSearchParams({ ...query, navigate: "yes", utm_source: "castrioto" })
  );
}
export const needsPix = (r) =>
  r.pix_required &&
  !r.pix_confirmed_at &&
  ["accepted", "on_the_way", "arrived"].includes(r.status);
export function googleMaps(r, k) {
  const p = point(r, k);
  return (
    "https://www.google.com/maps/dir/?" +
    new URLSearchParams({
      api: "1",
      destination: p ? p[1] + "," + p[0] : r[k + "_address"],
      travelmode: "driving",
      dir_action: "navigate",
    })
  );
}
