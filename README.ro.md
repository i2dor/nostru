# Nostru

Identitate Nostr. Bitcoin Silent Payments. Chei separate.

> _"Nostru" inseamna "al nostru" in romana - cheile tale, identitatea ta._

Un client social Nostr construit ca extensie de browser (Chrome MV3). Permite citirea si scrierea in reteaua Nostr, trimiterea de zaps cu un singur clic prin NWC si, daca pornesti functia, primirea de Bitcoin prin Silent Payments cu o cheie facuta doar pentru plati - totul fara a parasi browserul.

---

## Ce face

| Functie | Descriere |
|---------|-----------|
| **Feed social** | Feed principal via modelul outbox Nostr (NDK), cu raspunsuri, reactii, reposturi, citate si zaps |
| **Profiluri** | Vizualizarea oricarui profil Nostr, urmarire/anulare urmarire, numar de urmatori. In **Edit profile** iti incarci avatarul si bannerul de pe calculator |
| **Poze si video** | Arata postarile cu poze (NIP-68) si cu video (NIP-71) in feed, pe profiluri, in cautare si in citate, cu titlu, descriere si avertisment de continut. Daca un fisier lipseste, incearca celelalte servere. Raspunsurile tale la ele sunt comentarii (NIP-22) |
| **Postare de poze** | Adauga, lipeste sau trage poze intr-o nota sau intr-un raspuns. Locul, ora si aparatul foto sunt sterse din fisier. La **Post**, poza merge pe mai multe servere Blossom alese de tine (kind 10063), iar nota le numeste pe toate (NIP-92) |
| **Postare din orice pagina** | Click dreapta pe un text selectat, pe un link, pe o poza sau pe pagina si alege **Post on Nostr with Nostru**. Ajunge intr-o nota noua cu adresa paginii, fara coduri de urmarire, iar o poza vine cu descrierea ei (alt text). Un video ajunge ca link, la YouTube cu momentul la care erai. **Post** il apesi tu |
| **Cautare** | Gaseste oamenii in timp ce scrii: dupa nume, dupa adresa, ca `name@nostru.net`, sau dupa npub si nprofile. Intai cei pe care ii urmaresti, apoi reteaua ta, apoi cei urmariti de multi. Cautare full-text in postari, articole, poze si video, pe relay-uri publice de cautare. Filtre de autor, data, raspunsuri catre cineva (**Replying to**) si reteaua ta, plus cuvinte pe care vrei sa le excluzi |
| **Reads, Media, de descoperit** | **Reads** arata numai articole, iar **Media** numai poze si video, ambele din reteaua ta. **Search**, inainte sa scrii ceva, are **I am lucky**, care alege la intamplare o postare, un articol sau un om din reteaua ta mai larga, pe care nu il urmaresti. Are follow packs (NIP-51): citesti ce posteaza oamenii dintr-o lista sau ii urmaresti pe toti odata. Are si feeduri: ce i-a placut cel mai mult retelei tale in ultima zi, numarat pe dispozitivul tau, si feeduri facute de servicii (NIP-90), cerute fara numele tau |
| **Poze si video** | In proportiile lor, mai multe una langa alta. Un clic arata poza pe tot ecranul, urmatorul in marimea ei sau marita, iar inca unul o inchide. Zoom cu **+** si **-**, cu rotita sau cu doua degete, tragi ca sa o muti, iar sagetile trec la urmatoarea |
| **Comentarii la pagini web** | Apasa **Turn it on** la **Comment on any web page**, deasupra feed-ului din panoul lateral; pana atunci sunt oprite, iar Nostru nu are acces la site-uri. De atunci acolo sta randul **Comment on the open web page**, cu numele paginii. Intai vin comentariile retelei tale, iar cat timp nu exista, le vezi pe ale tuturor. Daca cineva din reteaua ta a comentat pagina deschisa (NIP-22), pictograma arata cate comentarii sunt, iar panoul lateral le arata; poti raspunde sau scrie unul, pe care il poti trimite si ca nota. Comentariile noi de la toate paginile sunt descarcate dinainte, iar adresele se compara pe dispozitivul tau, asa ca relay-urile nu afla ce pagini vizitezi, ci doar pe cele la care deschizi comentariile sau despre care scrii |
| **Autorul paginii** | Deasupra comentariilor unei pagini, Nostru spune daca pagina are un cont Nostr si te lasa sa urmaresti autorul. Spune unde a gasit contul (in pagina, in adresa ei sau numit de site, NIP-05) si daca profilul numeste si el site-ul. Pagina se citeste pe dispozitivul tau; relay-urile sunt intrebate de profil numai dupa ce dai click |
| **Evidentieri** | Marcheaza cuvinte pe o pagina, click dreapta, **Post on Nostr with Nostru** si bifeaza **Highlight it** (NIP-84). Ce a evidentiat reteaua ta pe pagina deschisa se vede cu **Show on the page** in panoul lateral, sau Nostru coloreaza singur (oprit la inceput) |
| **Reteaua ta** | Feed-ul Global arata oamenii pe care ii urmaresti si pe cei apropiati lor; **Everyone**, la palnie, opreste filtrul. Daca inca nu urmaresti pe nimeni, arata conturi populare |
| **Filtre pentru feed** | Palnia de deasupra feedului: alegi ce fel de postari arata Following si Global, ascunzi postari dupa cuvinte, expresii sau hashtaguri, si acoperi, ascunzi sau arati postarile sensibile (NSFW), asa cum le-au marcat autorii lor |
| **Scrii articole** | Texte lungi (NIP-23) cu titluri, text ingrosat, liste, citate, legaturi, cod si poze, din butoane sau ca Markdown, cu previzualizare. Titlu, coperta, rezumat si subiecte. Se salveaza criptat pe calculator cat timp scrii; poti schimba sau sterge un articol dupa publicare. **More**, **Write an article**. Notitele pentru tine au aceeasi formatare. Postarile scurte raman text simplu, ca in orice aplicatie Nostr. La **Simple** nu se vad |
| **Ciorne si postari programate** | Pastrezi cate ciorne vrei, cu pozele lor, criptate pe calculator. Cu **Same drafts on all your computers** din **Drafts** le ai pe toate, si articolele: copii criptate merg la relay-urile tale (NIP-37). Sau alegi ziua si ora unei postari: Nostru o semneaza pe loc si o trimite atunci, chiar si cu contul blocat. Chrome trebuie sa fie pornit; daca era inchis, postarea pleaca la urmatoarea pornire, in cel mult o zi |
| **Postari vocale** | Inregistrezi pana la un minut intr-o postare noua sau intr-un raspuns (NIP-A0) si asculti inainte sa publici. Cu text, e o postare obisnuita, pe care o arata orice aplicatie. Vocile altora se aud in feed si se incarca numai cand apesi **Play** |
| **Status** | O linie langa numele tau (NIP-38): ce faci, ce citesti sau ce asculti, cu link si cu sfarsit daca vrei. Statusul oamenilor pe care ii urmaresti sta sub numele lor in postari si se poate opri |
| **Sondaje** | Pui o intrebare cu pana la 10 raspunsuri (NIP-88), deschisa de la o ora pana la o luna sau fara sfarsit, si votezi in sondajele altora. Rezultatele, pentru toti si numai pentru reteaua ta, se numara pe dispozitivul tau. Voturile sunt publice |
| **Profiluri si postari** | Profiluri cu coduri QR pentru npub, adresa Lightning si cea Silent Payments. Un buton colorat deschide o postare noua peste aproape orice ecran |
| **Live-uri** | Urmaresti live-urile din reteaua ta si ale altora (NIP-53) in **Live**, cauti in ele, scrii in chatul lor si trimiti zap gazdei. Imaginea merge direct in panou, intr-un Chrome recent, si porneste numai cand apesi **Watch**. Sau **intri tu live**, cu camera, microfonul sau ecranul: imaginea merge direct de la calculatorul tau la cel mult 8 oameni pe care ii urmaresti sau carora le dai voie cand cer, fara server intre voi (WebRTC). **Tell people** posteaza linkul, zapurile apar mari peste imagine, iar reactiile nu cer semnatura. Cel mult 5 invitati intra pe ecran, ca intr-o videoconferinta, iar tu hotarasti cine se vede si cine se aude |
| **Insigne** | Primii utilizatori Nostru primesc insigne (NIP-58): **Last Block 2026**, **Genesis**, **The 100**, **Inner Circle** si **Bug Hunter**. Le da si le semneaza cel care face Nostru, deci nimeni nu si le poate inventa. Cea mai rara apare langa nume, iar toate pe profil. Contul Nostru, nostru@nostru.net, si al celui care il face au semne proprii. Pe ale tale le poti scoate sau le poti arata si in alte aplicatii |
| **Facturi Lightning** | O factura dintr-o postare sau dintr-un mesaj privat isi arata suma, pentru ce e si pana cand poate fi platita. O platesti din portofelul conectat, dupa un al doilea clic, sau cu codul QR |
| **Mute si bookmarks private** | Pe cine ai pus pe mute si ce ai salvat vezi numai tu (NIP-51, criptat). Nostru preia si ce ai schimbat in alte aplicatii |
| **Mesaje directe** | Mesaje private NIP-17: relay-urile nu vad cine le-a scris, iar mesajele merg pe relay-urile alese de cealalta persoana (kind 10050). Inainte sa publici lista ta, Nostru intreaba fiecare relay daca primeste mesaje pentru tine, fiindca multe cu plata le refuza; **Check them** intreaba din nou. Merg si mesajele vechi NIP-04; inainte sa incepi o astfel de conversatie, Nostru iti spune ce vad relay-urile. Trimite si o postare cuiva, din meniul ei **...**. Raspunzi sau reactionezi la un anumit mesaj si trimiti GIF-uri; reactiile calatoresc la fel de privat ca mesajele. Necunoscutii asteapta la **Message requests**, fara notificare. Grupuri de pana la 10 oameni in afara de tine, cu nume daca vrei. Fisiere de pana la 20 MB, criptate pe dispozitivul tau (AES-GCM, kind 15) inainte sa ajunga, sub o cheie facuta numai pentru acel fisier, pe servere Blossom care primesc fisiere criptate. **Notes to yourself** ajung numai pe relay-urile tale, cu o copie criptata pe calculator: etichete, fixare, liste de bifat, mementouri, arhiva si cautare; salvezi acolo postari, mesaje si pagini web si vezi notitele despre o pagina cand o deschizi. Cu **Same messages on all your computers**, sub conversatii, ce ai citit, fixat, arhivat sau sters si linkurile tale de grup sunt la fel pe toate calculatoarele: copii criptate merg la relay-urile tale (NIP-78) |
| **Portofel NWC** | Zaps Lightning cu un clic via Nostr Wallet Connect; afisare sold |
| **Lista de blocare** | Oamenii blocati raman numai pe acest calculator |
| **Cheia pe telefon** | Optional: cheia secreta ramane intr-o aplicatie de semnare, de exemplu Amber (NIP-46, scanezi un cod), si nu intra niciodata in browser; aprobi acolo ce semnezi. Merg si mesajele private: telefonul le deschide pentru Nostru cand apesi **Open my messages**. Silent Payments merge cu cheia de cautare din alt portofel. Pentru un cont care e deja in Nostru: **Settings**, **Account and keys**, **Move this key to your phone** |
| **Bridge NIP-07** | Semneaza pentru aplicatii web Nostr. Intreaba pe site, pe cont si pe tip de actiune; pentru actiunile sensibile (profil, lista de urmariti, stergeri, relay-uri, autentificari, adresa de plata) intreaba de fiecare data |
| **Silent Payments** | Oprite implicit. Cand le pornesti, primesti o adresa BIP-352 (`sp1...`) facuta din propria cheie de plata, separata de cheia Nostr. Ajunge pe profil doar cand o pui tu acolo |
| **Scanarea platilor** | Gaseste Silent Payments primite printr-un mic program de pe calculatorul tau (fara expunerea cheilor in cloud) |
| **Sweep** | Construieste si optional transmite o tranzactie de sweep semnata complet local |
| **GIF-uri** | Click dreapta pe un GIF de pe orice pagina, alegi **Keep this GIF in Nostru** si il folosesti in postari, raspunsuri si mesaje. Colectia ramane pe dispozitivul tau si nimeni nu afla ce cauti |
| **Emoji** | Un buton langa GIF-uri, in postari, raspunsuri, comentarii pe pagini si mesaje, cu cautare si cu cele folosite ultima data |
| **Cat vezi** | Trei niveluri: **Simple**, cu feedul, notificarile, mesajele si cautarea; **Standard**, si cu live-uri, notite, portofel si sondaje; **Nostr genius**, cu totul la vedere. O instalare noua incepe simplu si iti propune mai mult dupa cateva zile de folosire, numarate numai pe calculatorul tau. Un nivel nu ascunde nimic de tot: restul sta sub **More**, iar **Search** gaseste orice functie dupa nume |
| **Aspectul tau** | Deschis, inchis, negru sau ca pe calculator; sase culori, patru marimi de text si o afisare compacta. Meniul sus, in stanga sau in dreapta, si toata latimea unui tab. Intr-un tab, ce deschizi sta langa lista din care ai plecat, iar **Keep open** il tine acolo, de exemplu un live sau notitele tale, cat mergi mai departe; **Two columns** din **Settings** opreste asta. **Discreet mode** estompeaza mesajele si sumele pana pui mouse-ul pe ele |
| **Notificari** | Cauta la fiecare 5 minute, si imediat cat timp Nostru e deschis, raspunsuri, mentiuni, reactii, zaps si mesaje private. Arata numarul lor pe iconita Nostru si un pop-up; amandoua se pot opri din **Settings**, **Notifications** |

---

## Ce NU face

| Ce | De ce |
|----|-------|
| Pastreaza cheia privata neprotejata | Fiecare cont este salvat criptat cu propria parola (NIP-49). Cheia deblocata sta doar in `chrome.storage.session` (stearsa cand blochezi Nostru sau inchizi browserul) |
| Trimite cheia de scanare la vreun server | Cheia privata de scanare este derivata in memorie in extensie si transmisa numai procesului nativ local via Chrome Native Messaging - niciodata prin retea |
| Face o adresa de plata din npub-ul tau | Versiunile mai vechi aratau una pentru orice cont, fara sa il intrebe pe proprietar. Acum un profil arata doar adresa publicata de proprietarul lui |
| Transmite tranzactii automat | Transmiterea este intotdeauna o actiune explicita a utilizatorului printr-un buton dedicat |
| Colecteaza telemetrie | Zero analize, zero beacon-uri, zero scripturi terte |
| Foloseste scanarea in cloud | Scanarea ruleaza local via `host.py` folosind un server de index configurat de utilizator doar pentru date de bloc (tweaks), niciodata pentru chei private |
| Expune istoricul tranzactiilor | Iesirile Silent Payment nu sunt corelabile on-chain; fara reutilizare de xpub sau adrese |

---

## Silent Payments: oprite implicit, cu cheia lor separata

O adresa Silent Payment (`sp1...`, BIP-352) este o singura adresa pe care o poti da tuturor. Fiecare plata ajunge la alta adresa pe blockchain, asa ca nimeni nu poate aduna cat ai primit.

| In Nostru | Ce inseamna |
|-----------|-------------|
| **Oprite pana le pornesti** | Deschide **Wallet**, apoi **Silent Payments**, si apasa **Turn on Silent Payments**. Pana atunci Nostru nu iti face nicio adresa de plata. |
| **O cheie doar pentru plati** | Cheia de plata este aleatoare si nu are legatura cu cheia ta Nostr. Nimeni nu poate calcula aceasta adresa din npub-ul tau, iar nsec-ul singur nu poate cheltui banii. |
| **O salvezi tu** | Cheia de plata incepe cu `nostrupay1`. **Nsec-ul si parola nu o aduc inapoi.** Nostru arata adresa abia dupa ce apesi **I saved it, show my address**. |
| **Tu decizi cine o vede** | Adresa nu este pe profil pana nu apesi **Put on my profile**. Nostru o publica atunci ca event kind 30352 ([NIP-352](docs/nip-352.md)), si oricine iti deschide profilul te poate plati. |
| **O poti schimba** | **New address** face o adresa noua, cu cheia ei de plata, iar **Use a saved payment key** trece la adresa unei chei pe care o lipesti tu. Cheile folosite inainte sunt pastrate, deci gasesti in continuare platile catre adresele mai vechi. |
| **Cheia poate sta in afara** | **Use another wallet** foloseste cheia de cautare (`spscan1...`, BIP-392) din alt portofel Silent Payments, de exemplu unul de pe un telefon fara internet. Nostru gaseste platile si nu le poate cheltui: numai portofelul acela poate. Merge si cand cheia ta Nostr e intr-o aplicatie de semnare. Numai cu o adresa (`sp1...`), Nostru o arata altora, iar platile le cauti in portofelul acela. |
| **Te poti opri** | **Remove from profile** scoate adresa de pe profil, iar **Turn off** opreste functia. Relay-urile si oamenii pot pastra o copie a adresei, asa ca pot veni bani si dupa aceea. Nostru pastreaza cheile. |

Cum se face adresa din cheia de plata `d`, unde `P = d * G` (Y par, conform BIP-340):

    ScanPub  = P + tagged_hash("nostr-sp/scan",  P_compressed) * G
    SpendPub = P + tagged_hash("nostr-sp/spend", P_compressed) * G
    adresa   = bech32m([0x00] + ScanPub_33 + SpendPub_33)      # sp1...

Event-ul publicat contine si `P` (`payment_pubkey`). Cu el, cine are cheia privata de scanare poate afla cheia de plata, deci cheia de scanare este la fel de sensibila ca aceasta.

### Adresa mai veche, facuta din npub

Primele versiuni Nostru foloseau aceeasi formula chiar pe cheia Nostr (Nostr Silent Payments, NSP). Oricine putea calcula adresa din npub-ul tau, fara sa te intrebe, si nu o puteai opri fara sa iti schimbi npub-ul. Nostru nu o mai arata si nu o mai publica, dar doua lucruri raman adevarate:

- **Adresa poate fi calculata in continuare.** Alte aplicatii o pot arata, iar unii oameni poate au salvat-o. Banii trimisi acolo apartin celui care are nsec-ul.
- **Poti gasi si muta banii aceia.** In **Wallet**, **Silent Payments**, alege **Old: from your npub** la **Look for payments to**. Adresele facute cu "Det." in versiunile vechi sunt in aceeasi lista. Daca Silent Payments sunt oprite, apasa intai **Look for payments to an older address**.

Daca pe profilul tau a ramas o adresa veche, acelasi ecran o arata, cu **Remove from profile**.

---

## Avantaje si dezavantaje

**Ce castigi**

| | De ce conteaza |
|---|---------------|
| Acordul tau | Nimeni nu primeste o adresa de plata a ta daca nu o faci si nu o dai chiar tu. |
| Chei separate | Un nsec furat nu deschide singur platile tale, si poti schimba cheia de plata fara sa pierzi npub-ul si urmaritorii. |
| Fara legatura on-chain | Mai multe plati catre aceeasi adresa produc iesiri P2TR fara legatura intre ele. Analiza lantului nu le poate grupa. |
| Fara custode, fara canal | Spre deosebire de Lightning, fara lichiditate de canal sau nod online necesar. |

**Ce cedezi**

| | De ce conteaza |
|---|---------------|
| Inca o cheie de salvat | Daca pierzi si cheia de plata, si datele din browser, banii de la adresa aceea sunt pierduti. |
| Cine te poate plati | Doar cine primeste adresa de la tine sau o gaseste publicata. |
| Bani nedoriti | Odata adresa publica, oricine poate trimite bani la ea, si din surse ilegale, iar tu nu poti refuza. Tim Bouma a numit asta **culpabilitatea receptorului** (receiver culpability). |
| Negabilitatea expeditorului | Daca adresa ajunge legata de numele tau real, acum sau mai tarziu, si cel care a platit este legat de tine. Tim Bouma a numit asta **capcana donatorului** (donor entrapment). |
| Sensibilitatea cheii de scanare | Cine obtine cheia de scanare vede toate platile catre adresa si poate afla, uneori, cheia de plata. |
| Software local | Nostru are nevoie de un proces Python local (`host.py`) pentru scanare. Doar in browser nu se poate fara a trimite cheia de scanare la un server. |
| Dependenta de serverul de index | Scanarea necesita date tweak per bloc de la un server de index. Serverul implicit vede IP-ul tau si intervalul scanat. Un server propriu elimina asta. |
| Blocul de inceput | Daca nu stii cand ai dat prima data adresa, scanarea trebuie sa inceapa mai devreme si dureaza mai mult. |

---

## De ce o extensie si nu un site web

Scanarea Silent Payment necesita o cheie privata de scanare la fel de sensibila ca cheia de plata. Un site web - chiar si unul servit prin HTTPS sau din localhost - nu poate gestiona asta in siguranta. O extensie de browser poate.

| Capabilitate | Extensie | Site web |
|--------------|----------|----------|
| Stocare de chei in memorie inaccesibila scripturilor de pagina | `chrome.storage.session` | Nu exista echivalent; variabilele JS sunt accesibile oricarui script injectat |
| Comunicare cu un proces nativ local | `chrome.runtime.connectNative()` | Indisponibil - acest API este exclusiv pentru extensii |
| Injectarea unui semnatar NIP-07 in fiecare pagina | Content scripts cu acces la lumea `MAIN` | Ar necesita oricum o extensie de browser |
| Rularea de sarcini in fundal fara tab vizibil | Service worker + `chrome.alarms` | Necesita server sau tab intotdeauna deschis |
| Panou lateral langa orice pagina web | `chrome.sidePanel` | Imposibil fara extensie |
| Permisiuni pentru folosirea cheii, pe site, cont si actiune | Store propriu de permisiuni in extensie | Fara echivalent standard |

**Blocajul critic pentru un site web care scaneaza Silent Payments este Native Messaging.** `chrome.runtime.connectNative()` poate fi apelat doar din service worker-ele extensiei si din paginile extensiei - nu din nicio origine web, nici macar `localhost`. Nu exista solutie alternativa.

Fara Native Messaging, un site web care scaneaza Silent Payments are exact doua optiuni:

1. **Sa trimita cheia de scanare la un server.** Cheia privata de scanare este `cheia de plata + tagged_hash(...)` - cine o detine poate monitoriza fiecare iesire Silent Payment adresata tie, pentru totdeauna. A o da unui server transforma un protocol de plata care pastreaza confidentialitatea intr-un instrument de supraveghere.

2. **Sa scaneze in tab-ul browserului cu JavaScript.** Scanarea BIP-352 necesita multiplicare scalara secp256k1 pentru fiecare tranzactie din fiecare bloc de la inaltimea de nastere. La volumul tipic de retea (mii de tranzactii pe bloc, sute de blocuri de scanat), asta ar dura ore intr-un tab de browser - si s-ar opri in momentul in care tab-ul se inchide.

Modelul de extensie rezolva ambele probleme elegant:

- Service worker-ul din fundal deriveaza `scan_priv` in memorie din cheia de plata, pe care o poate citi doar cat timp contul este deblocat.
- Transmite cheia direct procesului local `host.py` printr-un pipe Unix (Chrome Native Messaging). Pipe-ul este privat pentru perechea de procese OS.
- `host.py` efectueaza computatia ECDH local, interogheaza doar datele de tweak per bloc (nu cheia) de la serverul de index si returneaza doar UTXO-urile care iti apartin.
- Cheia de scanare nu este scrisa nicaieri. Daca browserul se inchide in mijlocul scanarii, dispare. Exceptia e cheia pe care o lipesti din alt portofel: se pastreaza criptata.

Asta este posibil numai pentru ca extensia are `chrome.runtime.connectNative()`. Un site web, un PWA si o aplicatie web locala servita din `file://` sau `localhost` nu au aceasta capabilitate.

---

## De ce Nostru este o premiera

**Nicio extensie de browser nu a combinat vreodata o identitate sociala Nostr cu Bitcoin Silent Payments.**

Ce are diferit:

1. **O identitate, doua chei.** Cheia Nostr spune cine esti. O cheie de plata separata primeste banii. Singura legatura dintre ele este adresa pe care alegi sa o publici, semnata cu cheia Nostr, si o poti schimba sau scoate de pe profil.

2. **Oricine te poate plati privat, daca vrei tu.** Cu adresa pe profil, orice portofel compatibil BIP-352 te poate plati, iar pe blockchain nimic nu leaga doua plati catre tine.

3. **Cheia de scanare nu paraseste niciodata dispozitivul tau.** Service worker-ul din fundal o deriveaza in memorie din cheia de plata si o transmite direct unui proces Python local (`host.py`) printr-un pipe Unix (Chrome Native Messaging). Cheia de scanare nu este niciodata scrisa pe disc, niciodata inregistrata in log-uri, niciodata trimisa prin retea.

4. **Nu este necesar un nod blockchain.** Scanarea foloseste un server de index usor (configurabil de utilizator) care furnizeaza tweaks precomputate per tranzactie. Host-ul local verifica potrivirea criptografica si raporteaza numai UTXO-urile care iti apartin.

5. **Sweep complet fara semnatura terta.** Host-ul local construieste si semneaza tranzactia de sweep BIP-341 P2TR complet in Python folosind zero dependente externe. Extensia primeste tranzactia bruta si iti permite sa o transmiti sau sa o copiezi pentru trimitere manuala.

Combinatia - descoperire sociala via Nostr + plati primite silentioase + semnatura numai locala - nu a existat niciodata intr-o singura extensie de browser.

---

## Credite

Ideea de a mapa identitati Nostr la adrese Bitcoin Silent Payment a fost articulata de **Tim Bouma** (GitHub: trbouma, Nostr: @trbouma). Nota sa despre culpabilitatea receptorului si capcana donatorului in NSP (https://gist.github.com/trbouma/77648ebe1005b181b67d1c4b42c7f31d) este fundamentul intelectual al acestui proiect: a identificat atat puterea maparii (fiecare npub este deja un receptor Bitcoin) cat si tensiunea sa nerezolvata (consimtamant, culpabilitate, capcana). Nostru a inceput ca o implementare a acelei idei. Raspunsul lui la problema consimtamantului este o cheie de plata separata, oprita pana cand o pornesti; raspunsul la expunerea cheii de scanare este un program local care face scanarea.

---

## Standarde propuse

- [NIP-352](docs/nip-352.md) — *Bitcoin Silent Payment Address* — un event Nostr adresabil (kind:30352) care publica o adresa BIP-352 Silent Payment sub identitatea ta Nostr, fara a lega criptografic adresa de cheia Nostr. Poti schimba adresa sau o poti scoate. Este singura adresa de plata pe care Nostru o arata pe un profil. Cealalta abordare este NSP (PR [#2355](https://github.com/nostr-protocol/nips/pull/2355)), care calculeaza o adresa din orice npub; Nostru a folosit-o in primele versiuni, iar acum doar cauta banii trimisi la acele adrese.

---

## Arhitectura

```
Browser (Chrome MV3)
  sidepanel.html          <- Interfata React
      WalletScreen        <- NWC + Silent Payments
      ProfileView         <- arata adresa sp1 publicata pe profil
  background.ts           <- service worker
      Bridge NIP-07       <- semneaza pentru aplicatii web, intreaba pe site, cont, actiune
      Sondare notificari  <- DM-uri, zaps, mentiuni
      Handler SP          <- deriveaza chei in memorie, apeleaza host-ul nativ
         |
         | Chrome Native Messaging (stdin/stdout, prefix lungime LE 4 bytes)
         v
  host.py (proces local, fara acces la retea pentru chei)
      identify            <- verificare versiune si capabilitati
      scan                <- scanare ECDH BIP-352 peste tweaks de la serverul de index
      sweep               <- constructie tx BIP-341 P2TR + semnatura Schnorr
```

---

## Silent Payments - Cum se foloseste

### Pasul 1 - Instalarea host-ului nativ

Logica de scanare si semnare ruleaza ca script Python local. Nu are dependente externe (stdlib Python 3.9+ pur).

```bash
git clone https://github.com/i2dor/nostru
cd nostru/tools/nostru-sp
python3 install.py --extension-id=<ID_EXTENSIE_TA>
```

Daca ai instalat programul ajutator cu Nostru 0.1.0 sau mai vechi, ia codul nou (`git pull`) si ruleaza din nou ultima comanda: versiunile mai vechi nu puteau cauta cu serverul implicit, iar reteaua refuza tranzactiile lor de sweep.

Gaseste ID-ul extensiei tale la `chrome://extensions` (activeaza modul Developer). Il arata si ecranul Wallet, cu toata comanda, dupa ce pornesti Silent Payments.

Pentru a verifica instalarea:

```bash
python3 install.py --verify
```

Pentru dezinstalare:

```bash
python3 install.py --uninstall
```

### Pasul 2 - Pornirea Silent Payments

Deblocheaza Nostru, deschide **Wallet**, apoi **Silent Payments**.

1. Apasa **Turn on Silent Payments**. Daca ai deja o cheie de plata salvata, apasa **I already have a payment key** si lipeste-o.
2. In caseta **Save your payment key first**, apasa **Show** sau **Copy payment key** si pastreaza cheia acolo unde iti tii nsec-ul.
3. Apasa **I saved it, show my address**.

Ca sa revezi cheia mai tarziu, apasa **Payment key**. Daca ai folosit si alte chei, butonul se numeste **Payment keys** si le arata pe toate.

### Pasul 3 - Scanarea pentru plati

In **Wallet**, **Silent Payments**, alege adresa la **Look for payments to**. **Birthday height** e blocul de la care incepe cautarea: lasa-l gol pentru o adresa facuta aici de Nostru, care stie ziua si incepe cu o zi mai devreme. Pentru orice alta adresa, completeaza-l (**Find it for me** il estimeaza dupa cea mai veche postare a ta). Lasa **Tip height (opt)** gol ca sa cauti pana la cel mai nou bloc; Nostru ii afla numarul de la Esplora endpoint. Apoi alege o metoda:

| Metoda | Camp | Buton |
|--------|------|-------|
| **Index SP** (implicit) | SP index server | **Scan for payments** |
| **Esplora** | Esplora endpoint (max 20 blocuri) | **Scan via Esplora** |
| **O singura tranzactie** | txid | **Check tx** |

O plata noua apare dupa prima confirmare. Ca sa o vezi mai devreme, foloseste **Check tx** cu ID-ul tranzactiei.

In toate, host-ul local efectueaza ECDH cu cheia ta de scanare. Nicio informatie despre cheia privata nu paraseste dispozitivul. Vezi [Metode de scanare](#metode-de-scanare) pentru detalii.

### Pasul 4 - Sweep

Odata gasite UTXO-urile, introdu o adresa Bitcoin de destinatie si o rata de comision (sat/vB), apoi apasa **Build sweep transaction**. Host-ul local:

1. Deriveaza scalarul de cheltuire per iesire (`b_spend + t_k mod n`)
2. Calculeaza sighash-ul BIP-341 pentru fiecare input
3. Semneaza cu BIP-340 Schnorr folosind o valoare aux aleatoare
4. Returneaza tranzactia serialzata bruta

Dupa aceea poti:
- **Copy raw TX** - lipeste in orice instrument de transmitere Bitcoin
- **Broadcast** - trimite direct la mempool.space/api/tx

---

## Cum iti dai adresa

Trimite adresa `sp1...` celor care trebuie sa te plateasca sau apasa **Put on my profile**, ca sa o gaseasca oricine iti deschide profilul. Alte profiluri arata o adresa Silent Payment doar daca proprietarul lor a publicat una.

Expeditorii folosesc orice portofel compatibil BIP-352; nu au nevoie sa stie nimic despre Nostr.

---

## Testare cu un cont burner

Cea mai sigura modalitate de a verifica intregul flux (primire, scanare, sweep) fara a risca fonduri reale sau a lega identitatea principala.

### Ce ai nevoie

- Nostru instalat si host-ul nativ configurat (vezi Pasul 1 de mai sus)
- Un portofel compatibil BIP-352 pentru trimitere (de exemplu Cake Wallet sau Wasabi Wallet)
- O mica cantitate de Bitcoin mainnet (1000-5000 sat; peste limita de dust)

Testnet nu este recomandat - indexul implicit acopera numai mainnet.

### Pas cu pas

**1. Fa un cont burner**

In Nostru, deschide meniul de conturi, apasa **Add account** si fa un cont nou. NU publica nimic din el. Noteaza inaltimea curenta a blocului - aceasta este birthday height-ul tau.

**2. Porneste Silent Payments**

Fa [Pasul 2](#pasul-2---pornirea-silent-payments) cu contul burner si salveaza cheia lui de plata.

**3. Copiaza adresa**

Apasa **Copy** langa adresa `sp1...`. Nu o pune pe profil.

**4. Trimite la adresa SP**

Dintr-un portofel compatibil BIP-352, trimite la adresa `sp1...`. Noteaza:
- ID-ul tranzactiei (txid)
- Inaltimea blocului in care a fost confirmata

**5. Scaneaza**

In ecranul Wallet, seteaza **Birthday height** la inaltimea blocului din pasul 1 si **Tip height (opt)** la blocul curent. Apasa **Scan for payments** (foloseste indexul SP implicit). Daca indexul nu este disponibil, foloseste **Check tx** cu txid-ul sau **Scan via Esplora** — vezi [Metode de scanare](#metode-de-scanare).

**6. Sweep**

Introdu o adresa din portofelul tau, care incepe cu `bc1`, si o rata de comision, apoi apasa **Build sweep transaction**. Copiaza sau transmite tranzactia.

### Ce dovedeste un test reusit

| Verificare | Ce valideaza |
|-----------|-------------|
| Nostru arata adresa sp1 | Cheia de plata a fost facuta, salvata si transformata in adresa |
| Expeditorul foloseste portofel BIP-352 standard | Adresele sp1 Nostru sunt compatibile cu ecosistemul |
| Scanarea gaseste UTXO-ul | ECDH al host-ului nativ, interogarea serverului de index si derivarea cheilor functioneaza end-to-end |
| Sweep-ul se confirma | Semnatura BIP-341 P2TR si semnatura Schnorr sunt corecte |

Pastreaza cheia de plata a contului burner pana dupa ce ai mutat banii.

---

## Metode de scanare

Doua metode gasesc Silent Payments primite intr-un interval de blocuri, iar **Check tx** verifica o singura tranzactie, citita de la mempool.space. In toate, cheia privata de scanare ramane pe dispozitivul tau.

| Metoda | Protocol | Ideal pentru |
|--------|----------|-------------|
| **Index SP** | REST HTTP | Implicit; rapid; necesita un server de index BIP-352 |
| **Esplora** | REST HTTP | Fara index dedicat; preia blocuri brute local; max 20 blocuri per scanare |

### Index SP

Implicit: `https://silentpayments.dev/blindbit/mainnet`. Merge orice server cu API-ul BlindBit oracle v1, de exemplu `https://bitview.space/blindbit/mainnet` sau [unul propriu](https://github.com/setavenger/blindbit-oracle). Pentru fiecare bloc serverul da tweak-urile precalculate `input_hash × A_sum` si un filtru al iesirilor noi (BIP-158); host-ul local face ECDH si cere iesirile unui bloc numai cand filtrul arata ca poate fi o plata acolo. Platile sub 600 sat nu apar. Banii deja mutati apar numai daca bifezi **Also show payments that you already moved**, iar cautarea dureaza mai mult: un bloc care poate avea o plata e citit intreg de la exploratorul de blocuri (implicit `https://mempool.space`).

**Confidentialitate:** serverul de index vede IP-ul tau, intervalul de scanare (de la birthday la varf) si blocurile ale caror iesiri le ceri, ceea ce arata ca acolo poate fi o plata pentru tine. Nu vede cheia ta de scanare si nici care iesire e a ta.

### Esplora

Preia tranzactii brute dintr-un API Esplora public sau self-hosted (`https://mempool.space` implicit) si calculeaza tweaks local. Nu necesita server de index SP dedicat. Limitat la 20 de blocuri per scanare.

---

## Configurarea relay-urilor

Relay-urile implicite sunt listate in `src/core/ndk/config.ts`. Fiecare cont are relay-urile lui. Le poti adauga sau elimina din Setari, sau poti prelua lista pe care contul o are deja pe Nostr (NIP-65). Modificarile intra in vigoare imediat.

---

## Permisiuni

| Permisiune | De ce |
|------------|-------|
| `storage` | Salvarea conturilor, relay-urilor, blocurilor, ignorarilor, URI NWC |
| `sidePanel` | Deschiderea in panoul lateral al browserului |
| `nativeMessaging` | Conectarea la host-ul local `nostru.sp` pentru scanare/sweep Silent Payment |
| `notifications` | Notificari de sistem pentru mentiuni, zaps si DM-uri |
| `alarms` | Sondare in fundal la fiecare 5 minute |
| `scripting` | Pune codul de autentificare in pagini, numai cat timp **Sign in to websites with Nostru** este pornit. Citeste descrierea unei poze sau momentul unui video ales cu **Post on Nostr with Nostru**. Cauta contul Nostr al paginii la care deschizi comentariile |
| `contextMenus` | Intrarea **Post on Nostr with Nostru** din meniul de click dreapta. Nu da acces la pagini |
| `idle` | Blocheaza Nostru cand nimeni nu foloseste calculatorul |
| `activeTab` | Citeste descrierea pozei pe care dai click dreapta, numai in pagina aceea si numai dupa click |
| `https://*/*`, `http://*/*` (optional) | **Nu exista la instalare.** Chrome te intreaba cand pornesti **Sign in to websites with Nostru** sau **Comments on web pages**, iar accesul se da inapoi cand amandoua sunt oprite. Numai pentru GitHub cand apesi **Update** si pentru un singur server care altfel nu raspunde la un zap sau nu da o poza |

---

## Compilare din sursa

```bash
npm ci
npm run build        # build de productie -> dist/chrome-mv3/
npm run dev          # mod dev cu HMR
npm test             # teste unitare vitest
```

Incarca `dist/chrome-mv3/` ca extensie neimpachetata in Chrome.

**Primii pasi.** Dupa instalare, Nostru deschide o singura data o pagina de pornire: fixezi icoana, apesi pe ea, apoi faci un cont sau iti importi cheia. Unui cont nou ii sunt propusi oameni de urmarit: autorul Nostru, un cont recomandat de autor si conturi alese la intamplare dintre cele urmarite de mai multe persoane cunoscute. Nimeni nu este ales in locul tau. Ca sa deschizi Nostru intr-un tab in loc de panoul lateral, foloseste **Settings**, **Appearance**, **Open Nostru in**.

---

## Note de securitate

- **nsec nu trece niciodata prin retea.** Fiecare cont este salvat criptat cu propria parola (NIP-49, `ncryptsec`). Cheia deblocata sta in `chrome.storage.session` (numai memorie, stearsa cand blochezi Nostru sau inchizi browserul).
- **Site-urile raman afara pana le dai voie.** Nicio pagina nu contine cod Nostru pana nu pornesti **Settings**, **Web pages**, **Connected sites**, **Sign in to websites with Nostru**. Si dupa aceea, fiecare site te intreaba.
- **Nostru se blocheaza singur** dupa 15 minute fara activitate si cand se blocheaza ecranul calculatorului. Timpul se schimba in **Settings**, **Account and keys**, **Lock Nostru after**. O scanare de plati in curs se poate termina intai.
- **Legatura cu portofelul este salvata criptat**, cu o cheie facuta din nsec-ul tau, deci se deschide numai cat timp contul este deblocat.
- **Cheia de plata este salvata criptat** (AES-GCM, cu o cheie facuta din nsec), deci se deschide doar cat timp contul este deblocat. Pe alt calculator nsec-ul nu o aduce inapoi: ai nevoie de textul `nostrupay1...` pe care l-ai salvat.
- **scan_priv si spend_priv sunt derivate la cerere** si transmise numai host-ului nativ via stdin. Nu sunt niciodata scrise pe disc, niciodata inregistrate in log-uri, niciodata incluse in nicio cerere de retea.
- **Host-ul nativ este sandboxat.** Chrome Native Messaging limiteaza host-ul sa comunice numai cu extensii care listeaza numele sau in `allowed_origins`. Calea binarului host si ID-ul extensiei permise sunt setate la momentul instalarii.
- **Fisierul de setari nu contine secrete.** **Export settings** salveaza optiunile, relay-urile si listele de conturi blocate, ignorate, salvate si fixate. Cheile, parolele, legatura cu portofelul si permisiunile site-urilor nu sunt niciodata in el.
- **Nu exista secrete in acest depozitar.** Documentele de configurare folosesc substituenti; testele folosesc chei de test generate.
- **Necorelabilitatea iesirilor BIP-352** inseamna ca, chiar daca serverul de index este compromis, acesta afla numai ca cineva a scanat un interval de blocuri - nu ce iesiri iti apartin, deoarece pasul ECDH se produce local.

---

## Cum sa nu te doxezi

Silent Payments sparg analiza on-chain: doua plati catre aceeasi adresa produc iesiri fara legatura pe blockchain. Dar o adresa pusa pe profil este publica. Oricine o gaseste acolo stie ca te plateste *pe tine* si o poate pastra oricat vrea.

Acestea sunt riscurile practice si ce poti face in fiecare caz:

| Risc | Ce se scurge | Masura |
|------|-------------|--------|
| **Adresa pe profil** | Sta langa numele, poza si domeniul tau NIP-05. | Apasa **Put on my profile** doar daca vrei asta. Altfel trimite adresa direct celor care te platesc. |
| **Adresa mai veche, din npub** | Oricine o poate calcula in continuare, deci banii trimisi acolo sunt legati de npub-ul tau. | Da oamenilor doar adresa noua. |
| **Expunerea IP la relay-uri** | Fiecare relay inregistreaza IP-ul tau impreuna cu npub-ul tau. Mai multi operatori pot corela sesiunile tale. | Directioneaza traficul de relay prin Tor sau un VPN. |
| **Serverul de index SP** | Serverul de index (implicit: silentpayments.dev) vede IP-ul tau, intervalul de scanare (blocul de nastere pana la varf) si in ce blocuri poate fi o plata pentru tine. Nu vede cheia ta privata nici ce UTXOs iti apartin. | Gazdeste propriul index sau directioneaza cererile prin Tor. Seteaza un URL de server personalizat in ecranul Wallet. |
| **Difuzarea si cautarea tranzactiilor** | **Broadcast**, **Check tx**, **Find it for me** si un **Birthday height** gol intreaba mempool.space, care iti vede IP-ul si tranzactia sau blocul cautat. | Foloseste propriul nod Bitcoin sau copiaza TX-ul brut si trimite-l prin Tor cu un instrument separat. |
| **Cautarea** | Relay-urile de cautare si, pentru nume, serverul de cautare al Primal iti vad IP-ul si cuvintele cautate, si inceputul unui nume in timp ce scrii. | Foloseste Tor sau un VPN ori nu cauta lucruri private. |
| **NWC URI** | URI-ul tau `nostrwalletconnect://` este o acreditare de tip bearer. Cine o obtine poate goli portofelul pana la limita de cheltuieli configurata. | Nu o publica niciodata, nu face screenshot si nu o lipi intr-un document partajat. Trateaz-o cu aceeasi atentie ca nsec-ul tau. |
| **Metadatele kind:0 sunt permanente** | Numele, imaginea, NIP-05 si bio-ul sunt publicate pe relay-uri si legate permanent de npub-ul tau - si de adresa, daca ai pus una pe profil. | Revizuieste profilul inainte sa pui adresa pe el. |

**Separarea identitatilor**

Cheia de plata este deja separata de cheia Nostr. Pentru mai multa confidentialitate:

1. Nu pune adresa pe profil; trimite-o doar celor care te platesc.
2. Pentru alt grup de oameni, fa un al doilea cont pe care nu il folosesti niciodata pentru note sociale si porneste acolo Silent Payments. Primeste propria cheie de plata.
3. Nu muta banii din ambele la aceeasi adresa Bitcoin, pentru ca asta le leaga.

**Ce nu poti anula**

Relay-urile si oamenii pot pastra o adresa si dupa ce o scoti de pe profil, iar adresa mai veche poate fi calculata oricand din npub-ul tau. Banii trimisi la oricare dintre ele ajung in continuare la tine, asa ca pastreaza fiecare cheie de plata pe care ai folosit-o.

---

## Contact

Nostr: [npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7](https://njump.me/npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7)
