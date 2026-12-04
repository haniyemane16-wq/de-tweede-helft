const { test } = require("node:test");
const assert = require("node:assert");
const handler = require("../api/tweede-helft.js");
const { controleer, meldingHtml, onderwerp, teVeelAanvragen } = handler._intern;

const goed = { naam: "Sanne de Vries", mail: "sanne@example.org", wat: ["Voetbalschoenen"], maat: "36", hoe: "Ik breng het zelf naar de club" };

function nep(method, body, headers = {}) {
  const res = { statusCode: 0, headers: {}, body: "", setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
  return { req: { method, body, headers }, res };
}

test("controleer: accepteert een volledige aanmelding en weigert ongeldige", () => {
  assert.equal(controleer(goed).ok, true);
  assert.equal(controleer({ ...goed, naam: " " }).fout, "Vul je naam in.");
  assert.equal(controleer({ ...goed, mail: "x" }).ok, false);
  assert.equal(controleer({ ...goed, wat: [] }).ok, false);
  assert.equal(controleer({ ...goed, wat: ["Auto's"] }).ok, false);
  assert.equal(controleer({ ...goed, hoe: "anders" }).ok, false);
  assert.equal(controleer(null).ok, false);
});

test("regeleinden en lange tekst: geen vreemde onderwerpregel", () => {
  const c = controleer({ ...goed, naam: "Piet\r\nBcc: x@y.nl" + "a".repeat(300) });
  assert.equal(c.ok, true);
  assert.ok(!/[\r\n]/.test(c.a.naam));
  assert.ok(c.a.naam.length <= 100);
  assert.ok(!/[\r\n]/.test(onderwerp(c.a)));
});

test("meldingHtml: escapet wat de bezoeker invult", () => {
  const c = controleer({ ...goed, naam: "<script>alert(1)</script>", maat: '"><img src=x>' });
  const html = meldingHtml(c.a);
  assert.ok(!html.includes("<script>") && !html.includes("<img src=x>"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("rem: vijf per uur, de zesde niet", () => {
  const ip = "t-" + Math.random();
  for (let i = 0; i < 5; i++) assert.equal(teVeelAanvragen(ip, 1000 + i), false);
  assert.equal(teVeelAanvragen(ip, 1010), true);
  assert.equal(teVeelAanvragen(ip, 1000 + 3600000 + 100), false);
});

test("handler: GET geeft 405, ongeldig 400, bot-veld 200 zonder te versturen", async () => {
  let aangeroepen = 0;
  const echteFetch = global.fetch;
  global.fetch = async () => { aangeroepen++; return { ok: true }; };
  try {
    let n = nep("GET"); await handler(n.req, n.res); assert.equal(n.res.statusCode, 405);
    n = nep("POST", { naam: "" }, { "x-forwarded-for": "1.1.1.1" }); await handler(n.req, n.res); assert.equal(n.res.statusCode, 400);
    n = nep("POST", { website: "spam" }, { "x-forwarded-for": "1.1.1.2" }); await handler(n.req, n.res); assert.equal(n.res.statusCode, 200);
    assert.equal(aangeroepen, 0);
  } finally { global.fetch = echteFetch; }
});

test("handler: goede aanmelding gaat met de juiste gegevens naar Resend (nagebootst, niets echt verstuurd)", async () => {
  let aanroep = null;
  const echteFetch = global.fetch;
  global.fetch = async (url, opt) => { aanroep = { url, opt }; return { ok: true }; };
  process.env.RESEND_API_KEY = "re_nep_sleutel";
  try {
    const n = nep("POST", goed, { "x-forwarded-for": "2.2.2.2" });
    await handler(n.req, n.res);
    assert.equal(n.res.statusCode, 200);
    assert.equal(aanroep.url, "https://api.resend.com/emails");
    const b = JSON.parse(aanroep.opt.body);
    assert.equal(b.to, "h.yemane@student.han.nl");
    assert.equal(b.reply_to, "sanne@example.org");
    assert.match(b.subject, /Sanne de Vries/);
    assert.equal(aanroep.opt.headers.Authorization, "Bearer re_nep_sleutel");
  } finally { global.fetch = echteFetch; delete process.env.RESEND_API_KEY; }
});

test("handler: ontbrekende sleutel of Resend-fout geeft 500 met nette melding", async () => {
  const echteFetch = global.fetch;
  let n = nep("POST", goed, { "x-forwarded-for": "3.3.3.3" });
  delete process.env.RESEND_API_KEY; await handler(n.req, n.res); assert.equal(n.res.statusCode, 500);
  process.env.RESEND_API_KEY = "re_nep";
  global.fetch = async () => ({ ok: false, status: 422 });
  n = nep("POST", goed, { "x-forwarded-for": "4.4.4.4" }); await handler(n.req, n.res);
  assert.equal(n.res.statusCode, 500);
  assert.match(JSON.parse(n.res.body).error, /niet gelukt/);
  global.fetch = echteFetch; delete process.env.RESEND_API_KEY;
});
