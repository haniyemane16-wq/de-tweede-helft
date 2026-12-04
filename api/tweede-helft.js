// Aanmeldformulier van De Tweede Helft (losse site, los van LifeGix).
// Stuurt een aanmelding per e-mail naar de organisatoren via Resend.
// Er wordt niets opgeslagen en de bezoeker krijgt zelf geen mail.
//
// Instellingen (Vercel > Settings > Environment Variables):
//   RESEND_API_KEY     verplicht, een sleutel die alleen mails mag versturen
//   AANMELDING_NAAR    optioneel, standaard het HAN-adres hieronder
//   MAIL_VAN           optioneel, standaard "De Tweede Helft <hanibal@lifegix.nl>"

const STANDAARD_NAAR = "h.yemane@student.han.nl";
const STANDAARD_VAN = "De Tweede Helft <hanibal@lifegix.nl>";

const WAT_OPTIES = ["Voetbalschoenen", "Trainingskleding"];
const HOE_OPTIES = ["Ik breng het zelf naar de club", "Jullie halen het bij mij op"];
const MAIL_PATROON = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function tekst(waarde, max) {
  if (typeof waarde !== "string") return "";
  return waarde.replace(/[\u0000-\u001F\u007F​-‍⁠﻿]/g, " ").trim().slice(0, max);
}

function controleer(invoer) {
  if (typeof invoer !== "object" || invoer === null) return { ok: false, fout: "Ongeldig verzoek." };
  const naam = tekst(invoer.naam, 100);
  const mail = tekst(invoer.mail, 150);
  const maat = tekst(invoer.maat, 100);
  const hoe = tekst(invoer.hoe, 100);
  const wat = Array.isArray(invoer.wat)
    ? invoer.wat.map((x) => tekst(x, 50)).filter((x) => WAT_OPTIES.includes(x))
    : [];
  if (!naam) return { ok: false, fout: "Vul je naam in." };
  if (!MAIL_PATROON.test(mail)) return { ok: false, fout: "Vul een geldig e-mailadres in." };
  if (wat.length === 0) return { ok: false, fout: "Kies wat je hebt: schoenen, kleding of allebei." };
  if (!HOE_OPTIES.includes(hoe)) return { ok: false, fout: "Kies of je het brengt of laat ophalen." };
  return { ok: true, a: { naam, mail, wat: [...new Set(wat)], maat, hoe } };
}

function onderwerp(a) {
  return `Nieuwe aanmelding De Tweede Helft: ${a.naam}`;
}

function meldingHtml(a) {
  const rij = (label, waarde) =>
    `<tr><td style="padding:6px 16px 6px 0;color:#566179;vertical-align:top;">${label}</td><td style="padding:6px 0;font-weight:bold;">${waarde}</td></tr>`;
  return `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1b2433;">
  <h2 style="color:#0B1F5C;margin:0 0 16px 0;">Nieuwe aanmelding voor De Tweede Helft</h2>
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="font-size:15px;">
    ${rij("Naam", escapeHtml(a.naam))}
    ${rij("E-mail", `<a href="mailto:${escapeHtml(a.mail)}" style="color:#0077B6;">${escapeHtml(a.mail)}</a>`)}
    ${rij("Heeft", escapeHtml(a.wat.join(" en ")))}
    ${rij("Maat", escapeHtml(a.maat || "niet ingevuld"))}
    ${rij("Aanleveren", escapeHtml(a.hoe))}
  </table>
  <p style="margin:20px 0 0 0;font-size:14px;color:#566179;">Antwoord op deze mail om met deze persoon af te spreken hoe en wanneer het wordt ingeleverd. Het antwoord gaat rechtstreeks naar ${escapeHtml(a.mail)}.</p>
</div>`;
}

// Eenvoudige rem per IP-adres (per server-instantie: een rem, geen garantie).
const LIJST = new Map();
function teVeelAanvragen(ip, nu = Date.now(), max = 5, venster = 60 * 60 * 1000) {
  const recent = (LIJST.get(ip) || []).filter((t) => nu - t < venster);
  if (recent.length >= max) { LIJST.set(ip, recent); return true; }
  recent.push(nu); LIJST.set(ip, recent); return false;
}

function stuur(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

async function leesBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body);
  const delen = [];
  for await (const d of req) delen.push(d);
  return JSON.parse(Buffer.concat(delen).toString("utf8") || "{}");
}

async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return stuur(res, 405, { error: "Alleen POST." });
  }
  let body;
  try { body = await leesBody(req); } catch { return stuur(res, 400, { error: "Ongeldig verzoek." }); }

  // Verborgen veld dat alleen bots invullen: doen alsof het gelukt is, niets versturen.
  if (typeof body.website === "string" && body.website.trim() !== "") return stuur(res, 200, { ok: true });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "onbekend";
  if (teVeelAanvragen(ip)) {
    return stuur(res, 429, { error: "Je hebt al een paar keer iets verstuurd. Probeer het later opnieuw." });
  }

  const c = controleer(body);
  if (!c.ok) return stuur(res, 400, { error: c.fout });

  const sleutel = process.env.RESEND_API_KEY;
  if (!sleutel) {
    console.error("Tweede Helft: RESEND_API_KEY ontbreekt");
    return stuur(res, 500, { error: "Versturen is niet gelukt. Probeer het later opnieuw." });
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${sleutel}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.MAIL_VAN || STANDAARD_VAN,
        to: process.env.AANMELDING_NAAR || STANDAARD_NAAR,
        reply_to: c.a.mail,
        subject: onderwerp(c.a),
        html: meldingHtml(c.a),
      }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}`);
  } catch (err) {
    console.error("Tweede Helft: aanmelding versturen mislukt", err && err.message);
    return stuur(res, 500, { error: "Versturen is niet gelukt. Probeer het later opnieuw." });
  }
  return stuur(res, 200, { ok: true });
}

module.exports = handler;
module.exports._intern = { controleer, meldingHtml, onderwerp, teVeelAanvragen, escapeHtml };
