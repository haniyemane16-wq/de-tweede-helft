# De Tweede Helft

Landingspagina met aanmeldformulier voor de inzamelactie van Hanibal Yemane en Tim Kouws (HAN Nijmegen).

- `index.html`: de hele pagina. Instellingen staan bovenaan het script (`CONFIG`): einddatum, aantal ingeleverde items (teller), doel.
- `api/tweede-helft.js`: serverfunctie die de aanmelding per e-mail doorstuurt via Resend. Er wordt niets opgeslagen.

## Instellingen in Vercel (Settings > Environment Variables)
| Naam | Verplicht | Uitleg |
| --- | --- | --- |
| `RESEND_API_KEY` | ja | Resend-sleutel met alleen verzendrechten. Nooit in de code of in dit bestand zetten. |
| `AANMELDING_NAAR` | nee | Waar de aanmeldingen heen gaan. Standaard info@detweedehelft-actie.nl (stuurt door naar het HAN-adres, ingesteld bij mijn.host). |
| `MAIL_VAN` | nee | Afzender, bijvoorbeeld `De Tweede Helft <info@detweedehelft-actie.nl>` (dat domein moet dan in Resend geverifieerd zijn). |

## Tests
`npm test` (Node 20 of hoger, geen extra pakketten). De tests sturen geen echte mail: het versturen wordt nagebootst.
