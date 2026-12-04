# Takaovi: käyttöönotto ja ohjeet

Tämä haara (`vercel`) on sivuston Vercel-versio. `main` ja Netlify toimivat ennallaan siirtoon asti.

## Projektin luonti

1. Vercel → *Add New → Project* → tuo repo `Tuomaskarj/thobulizongs`.
2. Lisää alla olevat ympäristömuuttujat (Production ja Preview).
3. Julkaise `vercel`-haara. Esikatseluosoite vaatii Vercel-kirjautumisen. Takaovi tallentaa siihen haaraan, josta julkaisu on tehty.
4. Varmista AI Gatewayn krediitit ja aseta projektille kulukatto (esim. 2 $/kk).

## Ympäristömuuttujat (Vercel → projekti → Settings → Environment Variables)

| Nimi | Pakollinen | Mitä siihen laitetaan |
|---|---|---|
| `ADMIN_PASSWORD` | kyllä | Takaoven salasana, vähintään 12 merkkiä. Vaihto kirjaa kaikki ulos. |
| `GITHUB_TOKEN` | kyllä | GitHub → Settings → Developer settings → Fine-grained token. Vain tämä repo, oikeus *Contents: Read and write*. Merkitse vanhenemispäivä muistiin. |
| `RESEND_API_KEY` | lomakkeelle | API-avain resend.com-palvelusta. |
| `LOMAKE_VASTAANOTTAJA` | lomakkeelle | Sähköposti, johon keikkapyynnöt tulevat (useampi pilkulla). |
| `LOMAKE_LAHETTAJA` | ei | Esim. `bulizongs.fi <lomake@bulizongs.fi>`, kun verkkotunnus on vahvistettu Resendissä. Ilman tätä käytetään Resendin testiosoitetta, joka toimittaa vain Resend-tilin omaan sähköpostiin. |
| `CHAT_MODEL` | ei | Oletus `anthropic/claude-sonnet-5.5`. Halvempi: `anthropic/claude-haiku-5.5`. |

Muuttujat tulevat voimaan vasta uudessa julkaisussa (Redeploy).

Tekoäly kulkee Vercelin AI Gatewayn kautta ilman erillistä API-avainta. Gatewayssa pitää olla krediittejä. Kulukatto asetetaan projektille.

## Käyttäjälle

1. Avaa `/takaovi` ja kirjaudu salasanalla.
2. Kirjoita, mitä muutetaan. Kuva liitetään **Kuva**-painikkeella (enintään 3 kerralla).
3. Tarkista ehdotus ja paina **Julkaise**. Muutos näkyy muutaman minuutin kuluttua.

Puhelimella: selaimen jakovalikosta **Lisää aloitusnäytölle**.

Muokattavissa: keikat, uutiset, settilista, videot, palautteet sekä etusivun otsikko, teksti ja kaksi kuvaa. Bändisivu ja ulkoasu eivät ole muokattavissa.

## Siirto tuotantoon (vasta kun testiversio toimii)

1. Poista takaovella tehdyt testisisällöt.
2. Hae `main`-haaran uusimmat sisällöt `vercel`-haaraan (merge).
3. Pysäytä Netlifyn automaattiset koonnit (*Stop builds*). Vanha sivu jää näkyviin.
4. Yhdistä `vercel` → `main`. Vercel julkaisee sen tuotantoon. **Älä yhdistä ennen kohtaa 3.**
5. Lisää verkkotunnus Vercel-projektiin, kopioi kaikki DNS-tietueet (myös MX ja TXT) ja vaihda nimipalvelimet.
6. Testaa sivu, lomake, takaovi ja sähköposti.
7. Ota vanhat lomakelähetykset talteen Netlifystä ja peru maksullinen tilaus.

## Uudelle asiakkaalle

Kopioi `api/`, `server/`, `takaovi/` ja `vercel.json`. Muokkaa sisältötyypit tiedostoon `server/content.js` sekä bändin nimi tiedostoihin `server/agent.js`, `api/keikkapyynto.js` ja `takaovi/`. Tee oma Vercel-projekti, salasana, GitHub-token ja kulukatto.

## Sivujen tekstit

Kaikki sivujen kiinteät tekstit (otsikot, napit, Bändi-sivun historia, jäsenten nimet ja soittimet, alareuna) ovat muokattavissa takaovesta. Elementit on merkitty `data-teksti="avain"` -attribuutilla; HTML:n teksti on oletus ja muutokset tallentuvat tiedostoon `_tekstit/tekstit.md`, josta `build.py` vie ne `data.json`-tiedoston `tekstit`-osioon ja `tekstit.js` asettaa ne sivulle. Uuden muokattavan tekstin lisäys: lisää elementille `data-teksti` (pelkkää tekstiä sisältävä elementti). Rakennetta, uusia jäseniä tai osioita ei voi lisätä chatista.

## Kuvat

Asiakkaan lataamat kuvat pienennetään selaimessa JPEG:ksi (siirtoa varten), ja palvelin (`server/kuva.js`, sharp) muuntaa ne WebP:ksi ja rajaa täsmälleen paikkaansa sopiviksi (älykäs rajaus kasvojen/kohteen mukaan): uutisen kansikuva 1600×900, bändikuva 1200×900, keikkakuva 900×1200, jäsenkuvat 800×800. Kokoja muutetaan tiedostossa `server/kuva.js` ja ne vastaavat `styles.css`:n kuvasuhteita.

## Kumoaminen

Asiakas voi kirjoittaa chatille esimerkiksi "palauta aiempi versio" tai "palauta alkutilanne". Chat hakee takaoven viimeisimmät julkaisut (`julkaisuhistoria`), kertoo mitä ne sisälsivät ja ehdottaa sivun palauttamista tilaan, joka oli ennen valittua julkaisua (se ja sitä uudemmat takaoven julkaisut kumoutuvat). Kumoaminen näkyy tarkistuspaneelissa ja julkaistaan Julkaise-napilla kuten muutkin, ja se on oma commit, joten senkin voi kumota. Kumoaminen estetään, jos samoja tiedostoja on muutettu takaoven ulkopuolella (esim. suoraan GitHubissa). Silloin palautus tehdään käsin gitillä. Palautus toimii vain viimeisen 15 julkaisun ajalta.
