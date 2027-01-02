# Nostru

Nostr-Identitaet. Bitcoin Silent Payments. Getrennte Schluessel.

> _"Nostru" ist das rumaenische Wort fuer "unser" - deine Schluessel, deine Identitaet._

Ein Nostr-Social-Client als Browser-Erweiterung (Chrome MV3). Ermoeglicht das Lesen und Schreiben im Nostr-Netzwerk, das Senden von Zaps per Klick via NWC und, wenn du es einschaltest, den Empfang von Bitcoin ueber Silent Payments mit einem Schluessel nur fuer Zahlungen - alles ohne den Browser zu verlassen.

---

## Was es tut

| Funktion | Beschreibung |
|----------|--------------|
| **Social Feed** | Startseiten-Feed ueber das Nostr-Outbox-Modell (NDK), mit Antworten, Reaktionen, Reposts, Zitaten und Zaps |
| **Profile** | Beliebige Nostr-Profile anzeigen, folgen/entfolgen, Follower-Anzahl einsehen. Unter **Edit profile** laedst du Avatar und Banner vom Computer hoch |
| **Bilder und Videos** | Zeigt Bildbeitraege (NIP-68) und Videobeitraege (NIP-71) im Feed, in Profilen, in der Suche und in Zitaten, mit Titel, Beschreibung und Inhaltswarnung. Fehlt eine Datei, werden die anderen Server versucht. Deine Antworten darauf sind Kommentare (NIP-22) |
| **Bilder posten** | Bilder in eine Notiz oder Antwort einfuegen oder hineinziehen. Ort, Zeit und Kamera werden aus der Datei entfernt. Mit **Post** geht das Bild an mehrere Blossom-Server deiner Wahl (kind 10063), und die Notiz nennt alle Kopien (NIP-92) |
| **Von jeder Seite posten** | Rechtsklick auf markierten Text, einen Link, ein Bild oder die Seite und **Post on Nostr with Nostru** waehlen. Es kommt in eine neue Notiz mit der Adresse der Seite, ohne Tracking-Codes, und ein Bild bringt seine Beschreibung (Alt-Text) mit. Ein Video kommt als Link hinein, bei YouTube mit der Stelle, an der du warst. **Post** drueckst du selbst |
| **Suche** | Findet Menschen schon beim Tippen: nach Name, nach Adresse wie `name@nostru.net` oder nach npub und nprofile. Zuerst kommen die, denen du folgst, dann dein Netzwerk, dann die, denen viele folgen. Volltextsuche ueber Beitraege, Artikel, Bilder und Videos auf oeffentlichen Such-Relays. Filter fuer Autor, Datum, Antworten an jemanden (**Replying to**) und dein Netzwerk; unerwuenschte Woerter lassen sich ausschliessen |
| **Reads, Media, Entdecken** | **Reads** zeigt nur Artikel und **Media** nur Bilder und Videos, beides aus deinem Netzwerk. **Search** hat, bevor du etwas tippst, **I am lucky**: ein zufaelliger Beitrag, Artikel oder Mensch aus deinem weiteren Netzwerk, dem du noch nicht folgst. Es hat Follow Packs (NIP-51): Lies, was die Leute auf einer Liste schreiben, oder folge ihnen zusammen. Dazu kommen Feeds: was deinem Netzwerk am letzten Tag am besten gefiel, auf deinem Geraet gezaehlt, und Feeds von Diensten (NIP-90), ohne deinen Namen angefragt |
| **Bilder und Videos** | In ihren eigenen Proportionen, mehrere nebeneinander. Ein Klick zeigt ein Bild auf dem ganzen Bildschirm, der naechste in seiner eigenen Groesse oder vergroessert, und noch einer schliesst es. Zoom mit **+** und **-**, dem Mausrad oder zwei Fingern, ziehen zum Verschieben, Pfeiltasten fuer das naechste |
| **Kommentare zu Webseiten** | Druecke **Turn it on** bei **Comment on any web page**, ueber dem Feed in der Seitenleiste; bis dahin sind sie aus, und Nostru hat keinen Zugriff auf Websites. Danach steht dort die Zeile **Comment on the open web page** mit dem Namen der Seite. Zuerst kommen die Kommentare deines Netzwerks; solange es keine gibt, siehst du die von allen. Wenn jemand aus deinem Netzwerk die geoeffnete Seite kommentiert hat (NIP-22), zeigt das Symbol die Anzahl und die Seitenleiste die Kommentare; du kannst antworten oder selbst einen schreiben und ihn auch als Notiz teilen. Neue Kommentare zu allen Seiten werden vorab geladen und die Adressen auf deinem Geraet verglichen. Die Relays erfahren also nicht, welche Seiten du besuchst, nur die, deren Kommentare du oeffnest oder ueber die du schreibst |
| **Autor einer Seite** | Ueber den Kommentaren einer Seite sagt Nostru, wenn die Seite ein Nostr-Konto hat, und laesst dich dem Autor folgen. Es sagt, wo es das Konto gefunden hat (in der Seite, in ihrer Adresse oder von der Website genannt, NIP-05) und ob das Profil auch die Website nennt. Die Seite wird auf deinem Geraet gelesen; Relays werden erst nach deinem Klick nach dem Profil gefragt |
| **Markierungen** | Woerter auf einer Seite markieren, Rechtsklick, **Post on Nostr with Nostru** und **Highlight it** ankreuzen (NIP-84). Was dein Netzwerk auf der geoeffneten Seite markiert hat, zeigt **Show on the page** in der Seitenleiste, oder Nostru faerbt es von selbst (anfangs aus) |
| **Dein Netzwerk** | Der Global-Feed zeigt die Leute, denen du folgst, und die Leute in ihrer Naehe; **Everyone** beim Trichter schaltet den Filter aus. Folgst du noch niemandem, zeigt er beliebte Konten |
| **Filter fuer den Feed** | Der Trichter ueber dem Feed: Waehle, welche Arten von Beitraegen Following und Global zeigen, blende Beitraege nach Woertern, Ausdruecken oder Hashtags aus, und verdecke, verstecke oder zeige heikle Beitraege (NSFW), so wie ihre Autoren sie markiert haben |
| **Artikel schreiben** | Lange Texte (NIP-23) mit Ueberschriften, Fettschrift, Listen, Zitaten, Links, Code und Bildern, per Knopf oder als Markdown, mit Vorschau. Titel, Titelbild, Zusammenfassung und Themen. Beim Schreiben verschluesselt auf deinem Computer gespeichert; nach dem Veroeffentlichen kannst du einen Artikel aendern oder loeschen. **More**, **Write an article**. Notizen an dich selbst haben dieselbe Formatierung. Kurze Beitraege bleiben reiner Text, wie in jeder Nostr-App. Bei **Simple** nicht zu sehen |
| **Entwuerfe und spaeter posten** | Behalte so viele Entwuerfe, wie du willst, mit ihren Bildern, verschluesselt auf deinem Computer. Mit **Same drafts on all your computers** in **Drafts** hast du sie ueberall, auch Artikel: verschluesselte Kopien gehen an deine Relays (NIP-37). Oder waehle Tag und Uhrzeit fuer einen Beitrag: Nostru signiert ihn sofort und sendet ihn dann, auch bei gesperrtem Konto. Chrome muss laufen; war es geschlossen, geht der Beitrag beim naechsten Start hinaus, innerhalb eines Tages |
| **Sprachbeitraege** | Nimm bis zu einer Minute in einem neuen Beitrag oder einer Antwort auf (NIP-A0) und hoere sie vor dem Posten an. Mit Text ist es ein normaler Beitrag, den jede App zeigt. Die Stimmen anderer spielen im Feed und laden erst, wenn du **Play** drueckst |
| **Status** | Eine Zeile neben deinem Namen (NIP-38): was du tust, liest oder hoerst, auf Wunsch mit Link und Ende. Der Status der Leute, denen du folgst, steht in Beitraegen unter ihrem Namen und laesst sich dort ausschalten |
| **Umfragen** | Stelle eine Frage mit bis zu 10 Antworten (NIP-88), offen von einer Stunde bis zu einem Monat oder ohne Ende, und stimme in den Umfragen anderer ab. Ergebnisse fuer alle und nur fuer dein Netzwerk, auf deinem Geraet gezaehlt. Stimmen sind oeffentlich |
| **Profile und Beitraege** | Profile mit QR-Codes fuer npub, Lightning- und Silent-Payments-Adresse. Ein farbiger Knopf oeffnet das Feld fuer einen neuen Beitrag ueber fast jeder Ansicht |
| **Livestreams** | Sieh dir die Livestreams deines Netzwerks und anderer (NIP-53) unter **Live** an, durchsuche sie, schreib in ihrem Chat und schick dem Gastgeber einen Zap. Das Video laeuft im Panel, in einem aktuellen Chrome, und startet erst, wenn du **Watch** drueckst. Oder **geh selbst live**, mit Kamera, Mikrofon oder deinem Bildschirm: Das Video geht direkt von deinem Computer an bis zu 8 Leute, denen du folgst oder die du auf ihre Anfrage hereinlaesst, ohne Server dazwischen (WebRTC). **Tell people** schreibt einen Beitrag mit dem Link, Zaps erscheinen gross ueber dem Bild, und Reaktionen brauchen keine Signatur. Bis zu 5 Gaeste kommen mit ins Bild, wie in einer Videokonferenz, und du entscheidest, wer zu sehen und zu hoeren ist |
| **Abzeichen** | Die ersten Nutzer von Nostru bekommen Abzeichen (NIP-58): **Last Block 2026**, **Genesis**, **The 100**, **Inner Circle** und **Bug Hunter**. Der Macher von Nostru vergibt und signiert sie selbst, niemand kann sich eins ausdenken. Das seltenste steht neben dem Namen, alle stehen im Profil. Das Konto von Nostru selbst, nostru@nostru.net, und das seines Machers haben eigene Zeichen. Deine kannst du ablegen oder auch in anderen Apps zeigen |
| **Lightning-Rechnungen** | Eine Rechnung in einem Beitrag oder einer privaten Nachricht zeigt den Betrag, wofuer sie ist und bis wann sie bezahlt werden kann. Bezahle sie aus der verbundenen Wallet, nach einem zweiten Klick, oder mit dem QR-Code |
| **Private Listen** | Wen du stummschaltest und was du speicherst, siehst nur du (NIP-51, verschluesselt). Nostru uebernimmt auch, was du in anderen Apps geaendert hast |
| **Direktnachrichten** | Private Nachrichten nach NIP-17: Relays sehen nicht, wer sie geschrieben hat, und sie gehen an die Relays, die die andere Person gewaehlt hat (kind 10050). Bevor du deine eigene Liste veroeffentlichst, fragt Nostru jedes Relay, ob es Nachrichten fuer dich annimmt, denn viele bezahlte lehnen sie ab; **Check them** fragt noch einmal. Alte NIP-04-Nachrichten funktionieren auch; bevor du so eine Unterhaltung beginnst, sagt Nostru, was Relays sehen. Auch ein Beitrag laesst sich so verschicken, ueber sein Menue **...**. Auf eine einzelne Nachricht antworten oder reagieren und GIFs senden; Reaktionen reisen so privat wie die Nachrichten. Unbekannte warten unter **Message requests**, ohne Benachrichtigung. Gruppen mit bis zu 10 Leuten ausser dir, auf Wunsch mit Namen. Dateien bis 20 MB, auf deinem Geraet verschluesselt (AES-GCM, kind 15), bevor sie unter einem nur fuer diese Datei gemachten Schluessel auf Blossom-Server kommen, die verschluesselte Dateien annehmen. **Notes to yourself** gehen nur an deine eigenen Relays, mit einer verschluesselten Kopie auf deinem Computer: Etiketten, Anheften, Checklisten, Erinnerungen, Archiv und Suche; speichere dort Beitraege, Nachrichten und Webseiten und sieh deine Notizen zu einer Seite, wenn du sie oeffnest. Mit **Same messages on all your computers** unter den Unterhaltungen ist auf allen Computern gleich, was du gelesen, angeheftet, archiviert oder geloescht hast, auch deine Links zu Gruppen: verschluesselte Kopien gehen an deine Relays (NIP-78) |
| **NWC-Wallet** | Lightning-Zaps per Klick via Nostr Wallet Connect; Saldoanzeige |
| **Blockliste** | Geblockte Personen bleiben auf diesem Computer |
| **Schluessel auf dem Handy** | Optional: Der geheime Schluessel bleibt in einer Signier-App wie Amber (NIP-46, Code scannen) und kommt nie in den Browser; was du signierst, bestaetigst du dort. Auch private Nachrichten gehen: Das Handy oeffnet sie fuer Nostru, wenn du auf **Open my messages** klickst. Silent Payments gehen mit dem Suchschluessel einer anderen Wallet. Fuer ein Konto, das schon in Nostru ist: **Settings**, **Account and keys**, **Move this key to your phone** |
| **NIP-07-Bridge** | Signiert fuer Nostr-Web-Apps. Fragt pro Website, pro Konto und pro Art der Aktion; bei heiklen Aktionen (Profil, Folgeliste, Loeschungen, Relays, Anmeldungen, Zahlungsadresse) fragt sie jedes Mal |
| **Silent Payments** | Standardmaessig aus. Beim Einschalten bekommst du eine BIP-352-Adresse (`sp1...`) aus einem eigenen Zahlungsschluessel, getrennt von deinem Nostr-Schluessel. Auf dein Profil kommt sie nur, wenn du sie dort einstellst |
| **Zahlungen suchen** | Findet eingehende Silent Payments ueber ein kleines Programm auf deinem Computer (keine Schluesseloffenlegung in der Cloud) |
| **Sweep** | Erstellt und uebertraegt optional eine vollstaendig lokal signierte Sweep-Transaktion |
| **GIFs** | Rechtsklick auf ein GIF auf einer beliebigen Seite, **Keep this GIF in Nostru** waehlen und in Beitraegen, Antworten und Nachrichten benutzen. Die Sammlung bleibt auf deinem Geraet, und niemand erfaehrt, was du suchst |
| **Emojis** | Ein Knopf neben den GIFs, in Beitraegen, Antworten, Kommentaren zu Seiten und Nachrichten, mit Suche und den zuletzt benutzten |
| **Wie viel du siehst** | Drei Stufen: **Simple** mit Feed, Benachrichtigungen, Nachrichten und Suche; **Standard** auch mit Livestreams, Notizen, Wallet und Umfragen; **Nostr genius** mit allem im Blick. Eine neue Installation beginnt einfach und bietet nach einigen Tagen mehr an; die Tage werden nur auf deinem Computer gezaehlt. Keine Stufe versteckt etwas ganz: Der Rest steht unter **More**, und **Search** findet jede Funktion nach ihrem Namen |
| **Dein Aussehen** | Hell, dunkel, schwarz oder wie dein Computer; sechs Farben, vier Textgroessen und eine kompakte Ansicht. Das Menue oben, links oder rechts, und die volle Breite eines Tabs. In einem Tab steht das, was du oeffnest, neben der Liste, aus der du kommst, und **Keep open** haelt es dort, zum Beispiel einen Livestream oder deine Notizen, waehrend du weitergehst; **Two columns** in **Settings** schaltet das ab. **Discreet mode** macht Nachrichten und Betraege unscharf, bis die Maus darauf ist |
| **Benachrichtigungen** | Sieht alle 5 Minuten, und sofort solange Nostru offen ist, nach Antworten, Erwaehungen, Reaktionen, Zaps und privaten Nachrichten. Zeigt ihre Zahl auf dem Nostru-Symbol und ein Pop-up; beides laesst sich unter **Settings**, **Notifications** ausschalten |

---

## Was es NICHT tut

| Was | Warum |
|-----|-------|
| Deinen privaten Schluessel ungeschuetzt speichern | Jedes Konto wird mit seinem eigenen Passwort verschluesselt gespeichert (NIP-49). Der entsperrte Schluessel liegt nur in `chrome.storage.session` (geloescht, wenn du Nostru sperrst oder den Browser schliesst) |
| Deinen Scan-Schluessel an einen Server senden | Der private Scan-Schluessel wird im Speicher der Erweiterung abgeleitet und nur an den lokalen nativen Prozess via Chrome Native Messaging weitergegeben - niemals ueber das Netzwerk |
| Eine Zahlungsadresse aus deinem npub machen | Aeltere Versionen zeigten fuer jedes Konto eine an, ohne den Inhaber zu fragen. Jetzt zeigt ein Profil nur die Adresse, die sein Inhaber veroeffentlicht hat |
| Transaktionen automatisch uebertragen | Die Uebertragung ist immer eine explizite Benutzeraktion mit einer dedizierten Schaltflaeche |
| Telemetrie sammeln | Null Analysen, null Beacons, null Drittanbieter-Skripte |
| Cloud-Scanning verwenden | Das Scanning laeuft lokal via `host.py` und nutzt einen benutzerkonfigurierten Indexserver nur fuer Blockdaten (Tweaks), niemals fuer private Schluessel |
| Transaktionsverlauf offenlegen | Silent-Payment-Ausgaben sind on-chain nicht korrelierbar; keine xpub- oder Adresswiederverwendung |

---

## Silent Payments: standardmaessig aus, mit eigenem Schluessel

Eine Silent-Payment-Adresse (`sp1...`, BIP-352) ist eine einzige Adresse, die du allen geben kannst. Jede Zahlung landet auf der Blockchain bei einer anderen Adresse, also kann niemand zusammenzaehlen, was du bekommen hast.

| In Nostru | Was das heisst |
|-----------|----------------|
| **Aus, bis du sie einschaltest** | Oeffne **Wallet**, dann **Silent Payments**, und klicke auf **Turn on Silent Payments**. Bis dahin erstellt Nostru keine Zahlungsadresse fuer dich. |
| **Ein Schluessel nur fuer Zahlungen** | Der Zahlungsschluessel ist zufaellig und hat nichts mit deinem Nostr-Schluessel zu tun. Niemand kann diese Adresse aus deinem npub berechnen, und dein nsec allein kann das Geld nicht ausgeben. |
| **Du sicherst ihn selbst** | Der Zahlungsschluessel beginnt mit `nostrupay1`. **Dein nsec und dein Passwort stellen ihn nicht wieder her.** Nostru zeigt die Adresse erst, wenn du auf **I saved it, show my address** klickst. |
| **Du entscheidest, wer sie sieht** | Die Adresse steht nicht auf deinem Profil, bis du auf **Put on my profile** klickst. Nostru veroeffentlicht sie dann als Event kind 30352 ([NIP-352](docs/nip-352.md)), und jeder, der dein Profil oeffnet, kann dir Geld schicken. |
| **Du kannst sie aendern** | **New address** erstellt eine neue Adresse mit eigenem Zahlungsschluessel, **Use a saved payment key** wechselt zur Adresse eines Schluessels, den du einfuegst. Die frueheren Schluessel bleiben erhalten, also findest du weiterhin Zahlungen an die aelteren Adressen. |
| **Der Schluessel kann draussen bleiben** | **Use another wallet** nimmt den Suchschluessel (`spscan1...`, BIP-392) einer anderen Silent-Payments-Wallet, zum Beispiel auf einem Handy ohne Internet. Nostru findet dann die Zahlungen und kann sie nicht ausgeben: Das kann nur diese Wallet. Das geht auch, wenn dein Nostr-Schluessel in einer Signier-App ist. Nur mit einer Adresse (`sp1...`) zeigt Nostru sie anderen, und du suchst die Zahlungen in dieser Wallet. |
| **Du kannst aufhoeren** | **Remove from profile** nimmt die Adresse vom Profil, **Turn off** schaltet die Funktion aus. Relays und Leute koennen eine Kopie der Adresse behalten, also kann dort weiter Geld ankommen. Nostru behaelt die Schluessel. |

So entsteht die Adresse aus dem Zahlungsschluessel `d`, mit `P = d * G` (gerades Y gemaess BIP-340):

    ScanPub  = P + tagged_hash("nostr-sp/scan",  P_compressed) * G
    SpendPub = P + tagged_hash("nostr-sp/spend", P_compressed) * G
    Adresse  = bech32m([0x00] + ScanPub_33 + SpendPub_33)      # sp1...

Das veroeffentlichte Event nennt auch `P` (`payment_pubkey`). Damit kann jeder, der den privaten Scan-Schluessel hat, den Zahlungsschluessel berechnen. Der Scan-Schluessel ist also genauso heikel wie der Zahlungsschluessel selbst.

### Die aeltere Adresse aus deinem npub

Die ersten Versionen von Nostru wandten dieselbe Formel auf den Nostr-Schluessel selbst an (Nostr Silent Payments, NSP). Jeder konnte diese Adresse aus deinem npub berechnen, ohne dich zu fragen, und du konntest das nicht abstellen, ohne den npub zu wechseln. Nostru zeigt und veroeffentlicht sie nicht mehr, aber zwei Dinge gelten weiter:

- **Die Adresse laesst sich weiterhin berechnen.** Andere Apps zeigen sie vielleicht noch, und manche Leute haben sie vielleicht gespeichert. Geld, das dort ankommt, gehoert dem Inhaber des nsec.
- **Du kannst dieses Geld finden und verschieben.** Waehle in **Wallet**, **Silent Payments** unter **Look for payments to** den Eintrag **Old: from your npub**. Die Adressen, die aeltere Versionen mit "Det." erstellt haben, stehen in derselben Liste. Wenn Silent Payments aus sind, klicke zuerst auf **Look for payments to an older address**.

Steht noch eine alte Adresse auf deinem Profil, zeigt derselbe Bildschirm sie an, mit **Remove from profile**.

---

## Abwaegungen

**Was du gewinnst**

| | Warum es wichtig ist |
|---|---------------------|
| Deine Zustimmung | Niemand bekommt eine Zahlungsadresse von dir, die du nicht selbst erstellt und weitergegeben hast. |
| Getrennte Schluessel | Ein gestohlener nsec allein oeffnet deine Zahlungen nicht, und du kannst den Zahlungsschluessel wechseln, ohne npub und Follower zu verlieren. |
| Keine Verbindung on-chain | Mehrere Zahlungen an dieselbe Adresse erzeugen P2TR-Outputs ohne Zusammenhang. Chain-Analyse kann sie nicht buendeln. |
| Kein Verwahrer, kein Kanal | Im Gegensatz zu Lightning keine Kanalliquiditaet oder Online-Node erforderlich. |

**Was du aufgibst**

| | Warum es wichtig ist |
|---|---------------------|
| Ein Schluessel mehr zu sichern | Wenn du den Zahlungsschluessel und die Browserdaten verlierst, ist das Geld auf dieser Adresse verloren. |
| Reichweite | Zahlen kann nur, wer die Adresse von dir bekommt oder sie veroeffentlicht findet. |
| Unerwuenschtes Geld | Ist die Adresse oeffentlich, kann jeder Geld dorthin schicken, auch aus illegalen Quellen, und du kannst es nicht ablehnen. Tim Bouma nannte dies **Empfaenger-Schuld** (receiver culpability). |
| Absender-Deniabilitaet | Wird die Adresse jetzt oder spaeter mit deinem echten Namen verbunden, ist auch der Absender mit dir verbunden. Tim Bouma nannte dies **Spender-Falle** (donor entrapment). |
| Heikler Scan-Schluessel | Wer den Scan-Schluessel bekommt, sieht alle Zahlungen an diese Adresse und kann unter Umstaenden den Zahlungsschluessel berechnen. |
| Lokale Software | Nostru braucht zum Scannen einen lokalen Python-Prozess (`host.py`). Nur im Browser geht es nicht, ohne den Scan-Schluessel an einen Server zu senden. |
| Indexserver-Abhaengigkeit | Das Scannen benoetigt Tweak-Daten pro Block von einem Indexserver. Der Standard-Server sieht IP und Scanbereich. Ein eigener Server vermeidet das. |
| Startblock | Wenn du nicht weisst, wann du die Adresse zuerst weitergegeben hast, muss der Scan frueher beginnen und dauert laenger. |

---

## Warum eine Erweiterung und keine Website

Silent-Payment-Scanning erfordert einen privaten Scan-Schluessel, der so heikel ist wie der Zahlungsschluessel selbst. Eine Website - auch eine, die ueber HTTPS oder von localhost bereitgestellt wird - kann damit nicht sicher umgehen. Eine Browser-Erweiterung kann es.

| Faehigkeit | Erweiterung | Website |
|------------|-------------|---------|
| Schluesselspeicher im Speicher, fuer Seitenskripte nicht zugaenglich | `chrome.storage.session` | Kein Aequivalent; JS-Variablen sind durch beliebige injizierte Skripte erreichbar |
| Kommunikation mit einem lokalen nativen Prozess | `chrome.runtime.connectNative()` | Nicht verfuegbar - diese API ist nur fuer Erweiterungen |
| NIP-07-Unterzeichner in jede Seite injizieren | Content Scripts mit `MAIN`-Welt-Zugriff | Wuerde sowieso eine Browser-Erweiterung erfordern |
| Hintergrundaufgaben ohne sichtbaren Tab ausfuehren | Service Worker + `chrome.alarms` | Erfordert Server oder immer geoeffneten Tab |
| Seitenpanel neben beliebigen Webseiten | `chrome.sidePanel` | Ohne Erweiterung unmoeglich |
| Berechtigungen fuer den Schluesselzugriff, pro Website, Konto und Aktion | Eigener Berechtigungsspeicher in der Erweiterung | Kein Standardaequivalent |

**Der kritische Blocker fuer eine Website, die nach Silent Payments sucht, ist Native Messaging.** `chrome.runtime.connectNative()` kann nur aus Erweiterungs-Service-Workern und Erweiterungsseiten aufgerufen werden - nicht von einem Web-Ursprung, nicht einmal von `localhost`. Es gibt keinen Workaround.

Ohne Native Messaging hat eine Website, die nach Silent Payments sucht, genau zwei Optionen:

1. **Den Scan-Schluessel an einen Server senden.** Der private Scan-Schluessel ist `Zahlungsschluessel + tagged_hash(...)` - wer ihn haelt, kann jeden an dich adressierten Silent-Payment-Output fuer immer ueberwachen. Ihn einem Server zu geben, verwandelt ein datenschutzerhaltendes Zahlungsprotokoll in ein Ueberwachungswerkzeug.

2. **Im Browser-Tab mit JavaScript scannen.** BIP-352-Scanning erfordert secp256k1-Skalarmultiplikation fuer jede Transaktion in jedem Block seit der Geburtshoehe. Bei typischem Netzwerkvolumen (Tausende von Transaktionen pro Block, Hunderte zu scannende Bloecke) wuerde das in einem Browser-Tab Stunden dauern - und in dem Moment aufhoeren, in dem der Tab geschlossen wird.

Das Erweiterungsmodell loest beide Probleme sauber:

- Der Hintergrund-Service-Worker leitet `scan_priv` im Speicher aus dem Zahlungsschluessel ab, den er nur lesen kann, solange das Konto entsperrt ist.
- Er gibt den Schluessel direkt an den lokalen `host.py`-Prozess ueber eine Unix-Pipe weiter (Chrome Native Messaging). Die Pipe ist fuer das OS-Prozesspaar privat.
- `host.py` fuehrt die ECDH-Berechnung lokal durch, fragt nur die Block-Tweak-Daten (nicht den Schluessel) vom Indexserver ab und gibt nur die dir gehoerenden UTXOs zurueck.
- Der Scan-Schluessel wird nirgendwo geschrieben. Wenn der Browser mitten im Scanning schliesst, ist er weg. Die Ausnahme ist ein Schluessel, den du aus einer anderen Wallet einfuegst: Er wird verschluesselt gespeichert.

Das ist nur moeglich, weil die Erweiterung `chrome.runtime.connectNative()` hat. Eine Website, eine PWA und eine lokal von `file://` oder `localhost` bereitgestellte Web-App besitzen diese Faehigkeit nicht.

---

## Warum Nostru eine Premiere ist

**Noch keine Browser-Erweiterung hat jemals eine soziale Nostr-Identitaet mit Bitcoin Silent Payments kombiniert.**

Was anders ist:

1. **Eine Identitaet, zwei Schluessel.** Dein Nostr-Schluessel sagt, wer du bist. Ein getrennter Zahlungsschluessel empfaengt das Geld. Die einzige Verbindung ist die Adresse, die du veroeffentlichen willst, signiert mit deinem Nostr-Schluessel. Du kannst sie aendern oder vom Profil nehmen.

2. **Jeder kann dir privat Geld schicken, wenn du willst.** Steht die Adresse auf deinem Profil, kann dich jede BIP-352-kompatible Wallet bezahlen, und auf der Blockchain verbindet nichts zwei Zahlungen an dich.

3. **Der Scan-Schluessel verlaesst niemals dein Geraet.** Der Hintergrund-Service-Worker leitet ihn im Speicher aus dem Zahlungsschluessel ab und gibt ihn direkt an einen lokalen Python-Prozess (`host.py`) ueber eine Unix-Pipe weiter (Chrome Native Messaging). Der Scan-Schluessel wird niemals auf die Festplatte geschrieben, niemals geloggt, niemals ueber ein Netzwerk gesendet.

4. **Kein Blockchain-Node erforderlich.** Das Scanning verwendet einen leichtgewichtigen Indexserver (benutzerkonfigurierbar), der vorberechnete Tweaks pro Transaktion liefert. Der lokale Host ueberprueft die kryptografische Uebereinstimmung und meldet nur UTXOs, die dir gehoeren.

5. **Vollstaendiger Sweep ohne Drittanbieter-Signierung.** Der lokale Host erstellt und signiert die BIP-341-P2TR-Sweep-Transaktion vollstaendig in Python mit null externen Abhaengigkeiten. Die Erweiterung empfaengt die Rohtransaktion und laesst dich sie uebertragen oder fuer manuelle Einreichung kopieren.

Die Kombination - soziale Entdeckung via Nostr + lautloser eingehender Zahlungsempfang + ausschliesslich lokales Signieren - hat es noch nie in einer einzigen Browser-Erweiterung gegeben.

---

## Anerkennung

Die Idee, Nostr-Identitaeten auf Bitcoin-Silent-Payment-Adressen abzubilden, wurde von **Tim Bouma** (GitHub: trbouma, Nostr: @trbouma) formuliert. Seine Notiz ueber Empfaenger-Schuld und Spender-Falle im NSP-Kontext (https://gist.github.com/trbouma/77648ebe1005b181b67d1c4b42c7f31d) ist das intellektuelle Fundament dieses Projekts: Sie identifizierte sowohl die Staerke des Mappings (jeder npub ist bereits ein Bitcoin-Empfaenger) als auch seine ungeloeste Spannung (Zustimmung, Schuld, Falle). Nostru begann als Implementierung dieser Idee. Seine Antwort auf die Frage der Zustimmung ist ein getrennter Zahlungsschluessel, der aus bleibt, bis du ihn einschaltest; seine Antwort auf die Offenlegung des Scan-Schluessels ist ein lokales Programm, das den Scan ausfuehrt.

---

## Vorgeschlagene Standards

- [NIP-352](docs/nip-352.md) — *Bitcoin Silent Payment Address* — ein adressierbares Nostr-Event (kind:30352), das eine BIP-352-Silent-Payment-Adresse unter deiner Nostr-Identitaet veroeffentlicht, ohne die Adresse kryptografisch an den Nostr-Schluessel zu binden. Du kannst die Adresse aendern oder entfernen. Es ist die einzige Zahlungsadresse, die Nostru auf einem Profil zeigt. Der andere Ansatz ist NSP (PR [#2355](https://github.com/nostr-protocol/nips/pull/2355)), das aus jedem npub eine Adresse berechnet; Nostru nutzte es in den ersten Versionen und sucht jetzt nur noch nach Geld, das an diese Adressen ging.

---

## Architektur

```
Browser (Chrome MV3)
  sidepanel.html          <- React-Oberflaeche
      WalletScreen        <- NWC + Silent Payments
      ProfileView         <- zeigt die auf dem Profil veroeffentlichte sp1-Adresse
  background.ts           <- Service Worker
      NIP-07-Bridge       <- signiert fuer Web-Apps, fragt pro Website, Konto, Aktion
      Benachrichtigungsabfrage <- DMs, Zaps, Erwaehungen
      SP-Handler          <- leitet Schluessel im Speicher ab, ruft nativen Host auf
         |
         | Chrome Native Messaging (stdin/stdout, 4-Byte-LE-Laengenpraeffix)
         v
  host.py (lokaler Prozess, kein Netzwerkzugriff auf Schluessel)
      identify            <- Version- und Faehigkeitspruefung
      scan                <- BIP-352-ECDH-Scanning ueber Indexserver-Tweaks
      sweep               <- BIP-341-P2TR-Tx-Erstellung + Schnorr-Signatur
```

---

## Silent Payments - Verwendung

### Schritt 1 - Nativen Host installieren

Die Scan- und Signierlogik laeuft als lokales Python-Skript. Es hat keine externen Abhaengigkeiten (reines Python 3.9+ stdlib).

```bash
git clone https://github.com/i2dor/nostru
cd nostru/tools/nostru-sp
python3 install.py --extension-id=<DEINE_ERWEITERUNGS-ID>
```

Wer das Hilfsprogramm mit Nostru 0.1.0 oder aelter installiert hat, holt den neuen Code (`git pull`) und fuehrt den letzten Befehl noch einmal aus: aeltere Versionen konnten mit dem Standard-Server nicht suchen, und das Netzwerk lehnte ihre Sweep-Transaktionen ab.

Deine Erweiterungs-ID findest du unter `chrome://extensions` (Entwicklermodus aktivieren). Der Wallet-Bildschirm zeigt sie auch an, mit dem ganzen Befehl, sobald Silent Payments eingeschaltet sind.

Zur Ueberpruefung der Installation:

```bash
python3 install.py --verify
```

Zur Deinstallation:

```bash
python3 install.py --uninstall
```

### Schritt 2 - Silent Payments einschalten

Entsperre Nostru, oeffne **Wallet**, dann **Silent Payments**.

1. Klicke auf **Turn on Silent Payments**. Hast du schon einen gesicherten Zahlungsschluessel, klicke auf **I already have a payment key** und fuege ihn ein.
2. Klicke im Kasten **Save your payment key first** auf **Show** oder **Copy payment key** und bewahre den Schluessel dort auf, wo du deinen nsec aufbewahrst.
3. Klicke auf **I saved it, show my address**.

Um den Schluessel spaeter wieder zu sehen, klicke auf **Payment key**. Hattest du vorher andere Schluessel, heisst der Knopf **Payment keys** und zeigt alle.

### Schritt 3 - Nach Zahlungen scannen

Waehle in **Wallet**, **Silent Payments** die Adresse unter **Look for payments to**. **Birthday height** ist der Block, bei dem die Suche beginnt: Lass es bei einer hier in Nostru erstellten Adresse leer, denn Nostru kennt den Tag und beginnt einen Tag frueher. Bei jeder anderen Adresse fuelle es aus (**Find it for me** schaetzt es nach deinem aeltesten Beitrag). Lass **Tip height (opt)** leer, um bis zum neuesten Block zu suchen; Nostru fragt den Esplora-Endpunkt nach dessen Nummer. Dann waehle eine Methode:

| Methode | Feld | Schaltflaeche |
|---------|------|---------------|
| **SP-Index** (Standard) | SP index server | **Scan for payments** |
| **Esplora** | Esplora endpoint (max. 20 Bloecke) | **Scan via Esplora** |
| **Eine Transaktion** | txid | **Check tx** |

Eine neue Zahlung erscheint nach ihrer ersten Bestaetigung. Um sie frueher zu sehen, verwende **Check tx** mit ihrer Transaktions-ID.

Bei allen fuehrt der lokale Host ECDH mit deinem Scan-Schluessel durch. Es werden keine privaten Schluessel an externe Server gesendet. Siehe [Scan-Backends](#scan-backends) fuer Details.

### Schritt 4 - Sweep

Sobald UTXOs gefunden wurden, gib eine Ziel-Bitcoin-Adresse und eine Gebuehrenrate (sat/vB) ein und klicke dann auf **Build sweep transaction**. Der lokale Host:

1. Leitet den Ausgabeskalar pro Output ab (`b_spend + t_k mod n`)
2. Berechnet den BIP-341-Sighash fuer jeden Input
3. Signiert mit BIP-340 Schnorr unter Verwendung eines zufaelligen Aux-Werts
4. Gibt die serialisierte Rohtransaktion zurueck

Danach kannst du:
- **Copy raw TX** - in ein beliebiges Bitcoin-Uebertragungswerkzeug einfuegen
- **Broadcast** - sendet direkt an mempool.space/api/tx

---

## Deine Adresse teilen

Schicke deine `sp1...`-Adresse den Leuten, die dir Geld senden sollen, oder klicke auf **Put on my profile**, damit jeder sie findet, der dein Profil oeffnet. Andere Profile zeigen nur dann eine Silent-Payment-Adresse, wenn ihr Inhaber eine veroeffentlicht hat.

Absender verwenden eine beliebige BIP-352-kompatible Wallet; sie muessen nichts ueber Nostr wissen.

---

## Testen mit einem Wegwerf-Konto

Der sicherste Weg, den gesamten Ablauf (empfangen, scannen, sweepen) ohne echte Mittel oder Verknuepfung mit der Hauptidentitaet zu verifizieren.

### Was du brauchst

- Nostru installiert und den nativen Host eingerichtet (siehe Schritt 1 oben)
- Eine BIP-352-kompatible Sender-Wallet (zum Beispiel Cake Wallet oder Wasabi Wallet)
- Eine kleine Menge Mainnet-Bitcoin (1000-5000 Sat reichen; ueber dem Dust-Limit bleiben)

Testnet wird nicht empfohlen - der Standard-Index deckt nur Mainnet ab.

### Schritt fuer Schritt

**1. Wegwerf-Konto anlegen**

Oeffne in Nostru das Kontomenue, klicke auf **Add account** und lege ein neues Konto an. Veroeffentliche NICHTS von diesem Konto. Notiere die aktuelle Blockhoehe - das ist deine Birthday height.

**2. Silent Payments einschalten**

Fuehre [Schritt 2](#schritt-2---silent-payments-einschalten) mit dem Wegwerf-Konto aus und sichere seinen Zahlungsschluessel.

**3. Adresse kopieren**

Klicke auf **Copy** neben der `sp1...`-Adresse. Stelle sie nicht auf das Profil.

**4. An die SP-Adresse senden**

Von einer BIP-352-kompatiblen Wallet an die `sp1...`-Adresse senden. Notiere:
- Die Transaktions-ID (txid)
- Die Blockhoehe, in der sie bestaetigt wurde

**5. Scannen**

Im Wallet-Bildschirm **Birthday height** auf die Blockhoehe aus Schritt 1 und **Tip height (opt)** auf den aktuellen Block setzen. Auf **Scan for payments** klicken (verwendet den Standard-SP-Index). Falls der Index nicht verfuegbar ist, **Check tx** mit der txid oder **Scan via Esplora** verwenden — siehe [Scan-Backends](#scan-backends).

**6. Sweep**

Eine Adresse der eigenen Wallet, die mit `bc1` beginnt, und die Gebuehrenrate eingeben, dann **Build sweep transaction** klicken. Rohtransaktion kopieren oder senden.

### Was ein erfolgreicher Test beweist

| Pruefung | Was validiert wird |
|----------|-------------------|
| Nostru zeigt die sp1-Adresse | Der Zahlungsschluessel wurde erstellt, gesichert und in eine Adresse umgewandelt |
| Absender verwendet Standard-BIP-352-Wallet | Nostru sp1-Adressen sind mit dem oekosystem kompatibel |
| Scan findet UTXO | Nativer Host ECDH, Indexserver-Abfrage und Schluesselderiavtion funktionieren End-to-End |
| Sweep wird bestaetigt | BIP-341 P2TR-Signierung und Schnorr-Signatur sind korrekt |

Bewahre den Zahlungsschluessel des Wegwerf-Kontos auf, bis das Geld verschoben ist.

---

## Scan-Backends

Zwei Methoden finden eingehende Silent Payments in einem Blockbereich, und **Check tx** prueft eine einzelne Transaktion, gelesen von mempool.space. Bei allen bleibt der private Scan-Schluessel auf deinem Geraet.

| Backend | Protokoll | Am besten fuer |
|---------|-----------|---------------|
| **SP-Index** | REST HTTP | Standard; schnell; benoetigt BIP-352-Indexserver |
| **Esplora** | REST HTTP | Kein Index noetig; laedt Rohbloecke lokal; max. 20 Bloecke pro Scan |

### SP-Index

Standard: `https://silentpayments.dev/blindbit/mainnet`. Jeder Server mit der BlindBit-Oracle-v1-API funktioniert, zum Beispiel `https://bitview.space/blindbit/mainnet` oder [ein eigener](https://github.com/setavenger/blindbit-oracle). Der Server liefert pro Block die vorberechneten `input_hash × A_sum`-Tweaks und einen Filter der neuen Ausgaenge (BIP-158); der lokale Host fuehrt ECDH durch und fragt die Ausgaenge eines Blocks nur ab, wenn laut Filter eine Zahlung darin sein kann. Zahlungen unter 600 Sat erscheinen nicht. Schon verschobenes Geld erscheint nur mit **Also show payments that you already moved**. Das dauert laenger, und ein Block mit einer moeglichen Zahlung wird ganz vom Block-Explorer gelesen (standardmaessig `https://mempool.space`).

**Datenschutz:** Der Indexserver sieht deine IP, den Scanbereich (Geburts- bis Spitzenhoehe) und die Bloecke, deren Ausgaenge du abfragst. Das deutet an, dass dort eine Zahlung an dich ist. Deinen Scan-Schluessel und deinen Ausgang sieht er nicht.

### Esplora

Laedt Rohtransaktionen von einem oeffentlichen oder selbst gehosteten Esplora-API (`https://mempool.space` als Standard) und berechnet Tweaks lokal. Kein dedizierter SP-Index erforderlich. Auf 20 Bloecke pro Scan begrenzt.

---

## Relay-Konfiguration

Standard-Relays sind in `src/core/ndk/config.ts` aufgelistet. Jedes Konto hat seine eigenen Relays. Du kannst sie in den Einstellungen hinzufuegen oder entfernen oder die Liste uebernehmen, die das Konto schon auf Nostr hat (NIP-65). Aenderungen treten sofort in Kraft.

---

## Berechtigungen

| Berechtigung | Warum |
|--------------|-------|
| `storage` | Konten, Relays, Bloecke, Stummschaltungen, NWC-URI speichern |
| `sidePanel` | In der Seitenleiste des Browsers oeffnen |
| `nativeMessaging` | Verbindung zum lokalen Host `nostru.sp` fuer Silent-Payment-Scan/-Sweep |
| `notifications` | Systembenachrichtigungen fuer Erwaehungen, Zaps und DMs |
| `alarms` | Hintergrundabfrage alle 5 Minuten |
| `scripting` | Setzt den Anmeldecode in Webseiten ein, nur solange **Sign in to websites with Nostru** an ist. Liest die Beschreibung eines Bildes oder die Stelle eines Videos, das du mit **Post on Nostr with Nostru** waehlst. Sucht das Nostr-Konto der Seite, deren Kommentare du oeffnest |
| `contextMenus` | Der Eintrag **Post on Nostr with Nostru** im Rechtsklickmenue. Gibt keinen Zugriff auf Seiten |
| `idle` | Sperrt Nostru, wenn niemand den Computer benutzt |
| `activeTab` | Liest die Beschreibung des Bildes, auf das du rechts klickst, nur auf dieser Seite und erst nach dem Klick |
| `https://*/*`, `http://*/*` (optional) | **Bei der Installation nicht vorhanden.** Chrome fragt dich, wenn du **Sign in to websites with Nostru** oder **Comments on web pages** einschaltest, und der Zugriff wird zurueckgegeben, wenn beide aus sind. Nur fuer GitHub, wenn du **Update** drueckst, und fuer einen einzelnen Server, der sonst auf einen Zap nicht antwortet oder ein Bild nicht hergibt |

---

## Aus dem Quellcode erstellen

```bash
npm ci
npm run build        # Produktions-Build -> dist/chrome-mv3/
npm run dev          # Dev-Modus mit HMR
npm test             # Vitest-Einheitentests
```

Lade `dist/chrome-mv3/` als entpackte Erweiterung in Chrome.

**Erste Schritte.** Nach der Installation oeffnet Nostru einmal eine Willkommensseite: Symbol anheften, darauf klicken, dann ein Konto anlegen oder deinen Schluessel importieren. Einem neuen Konto werden Leute zum Folgen vorgeschlagen: der Macher von Nostru, ein vom Macher empfohlenes Konto und zufaellig gewaehlte Konten, denen mehrere bekannte Leute folgen. Niemand wird fuer dich ausgewaehlt. Um Nostru in einem Tab statt in der Seitenleiste zu oeffnen, nutze **Settings**, **Appearance**, **Open Nostru in**.

---

## Sicherheitshinweise

- **Der nsec geht nie ueber das Netzwerk.** Jedes Konto wird mit seinem eigenen Passwort verschluesselt gespeichert (NIP-49, `ncryptsec`). Der entsperrte Schluessel liegt in `chrome.storage.session` (nur Speicher, geloescht, wenn du Nostru sperrst oder den Browser schliesst).
- **Websites bleiben draussen, bis du sie hereinlaesst.** Keine Seite enthaelt Code von Nostru, bis du **Settings**, **Web pages**, **Connected sites**, **Sign in to websites with Nostru** einschaltest. Auch danach fragt dich jede Website.
- **Nostru sperrt sich selbst** nach 15 Minuten ohne Benutzung und wenn der Bildschirm des Computers gesperrt wird. Die Zeit aenderst du unter **Settings**, **Account and keys**, **Lock Nostru after**. Eine laufende Zahlungssuche darf erst fertig werden.
- **Die Wallet-Verbindung wird verschluesselt gespeichert**, mit einem Schluessel aus deinem nsec. Sie oeffnet sich nur, solange das Konto entsperrt ist.
- **Der Zahlungsschluessel wird verschluesselt gespeichert** (AES-GCM, mit einem Schluessel aus deinem nsec) und oeffnet sich also nur, solange das Konto entsperrt ist. Auf einem anderen Computer stellt der nsec ihn nicht wieder her: Du brauchst den Text `nostrupay1...`, den du gesichert hast.
- **scan_priv und spend_priv werden auf Anfrage abgeleitet** und nur ueber stdin an den nativen Host weitergegeben. Sie werden niemals auf die Festplatte geschrieben, niemals geloggt, niemals in einer Netzwerkanfrage uebertragen.
- **Der native Host ist sandboxed.** Chrome Native Messaging beschraenkt den Host darauf, nur mit Erweiterungen zu kommunizieren, die seinen Namen in `allowed_origins` auflisten. Der Host-Binaerpfad und die erlaubte Erweiterungs-ID werden bei der Installation festgelegt.
- **Die Einstellungsdatei enthaelt keine Geheimnisse.** **Export settings** speichert deine Schalter, Relays und die Listen der blockierten, stummgeschalteten, gespeicherten und angehefteten Eintraege. Schluessel, Passwoerter, die Wallet-Verbindung und die Berechtigungen von Websites sind nie darin.
- **Keine Geheimnisse in diesem Repository.** Setup-Dokumente verwenden Platzhalter; Tests verwenden generierte Wegwerf-Schluessel.
- **Die Output-Unkorrelierbarkeit von BIP-352** bedeutet, dass selbst wenn der Indexserver kompromittiert wird, er nur erfaehrt, dass jemand einen Blockbereich gescannt hat - nicht welche Outputs dir gehoeren, da der ECDH-Schritt lokal erfolgt.

---

## Wie man sich nicht selbst doxxed

Silent Payments brechen die On-Chain-Analyse: Zwei Zahlungen an dieselbe Adresse erzeugen Outputs ohne Zusammenhang auf der Blockchain. Eine Adresse auf deinem Profil ist aber oeffentlich. Jeder, der sie dort findet, weiss, dass er *dich* bezahlt, und kann sie beliebig lange aufbewahren.

Dies sind die praktischen Risiken und was dagegen zu tun ist:

| Risiko | Was durchsickert | Gegenmassnahme |
|--------|-----------------|----------------|
| **Adresse auf dem Profil** | Sie steht neben deinem Namen, deinem Bild und deiner NIP-05-Domain. | Klicke nur dann auf **Put on my profile**, wenn du das willst. Sonst schicke die Adresse direkt an die Leute, die dich bezahlen. |
| **Aeltere Adresse aus dem npub** | Jeder kann sie weiterhin berechnen, also ist dorthin gesendetes Geld mit deinem npub verbunden. | Gib nur die neue Adresse weiter. |
| **Relay-IP-Offenlegung** | Jedes Relay protokolliert deine IP zusammen mit deinem npub. Mehrere Betreiber koennen dich sitzungsuebergreifend korrelieren. | Leite Relay-Traffic ueber Tor oder ein VPN. |
| **SP-Indexserver** | Der Indexserver (Standard: silentpayments.dev) sieht deine IP, deinen Scan-Bereich (Geburtsblock bis Spitze) und in welchen Bloecken eine Zahlung an dich sein kann. Er sieht weder deinen privaten Schluessel noch welche UTXOs dir gehoeren. | Betreibe einen eigenen Index oder leite Anfragen ueber Tor. Setze eine benutzerdefinierte Server-URL im Wallet-Bildschirm. |
| **Transaktionen senden und nachschlagen** | **Broadcast**, **Check tx**, **Find it for me** und ein leeres **Birthday height** fragen mempool.space. Es sieht deine IP und die Transaktion oder den Block, nach dem du fragst. | Verwende deinen eigenen Bitcoin-Knoten oder kopiere die Rohtransaktion und uebertrage sie ueber Tor mit einem separaten Tool. |
| **Suche** | Die Such-Relays und, fuer Namen, der Suchserver von Primal sehen deine IP und deine Suchwoerter, auch den Anfang eines Namens beim Tippen. | Verwende Tor oder ein VPN, oder suche nicht nach privaten Dingen. |
| **NWC-URI** | Deine `nostrwalletconnect://`-URI ist ein Bearer-Credential. Wer sie erhaelt, kann dein Wallet bis zum konfigurierten Ausgabelimit leeren. | Veroeffentliche sie niemals, mache keinen Screenshot davon und fuege sie nicht in ein gemeinsam genutztes Dokument ein. Behandle sie mit derselben Sorgfalt wie deinen nsec. |
| **Kind:0-Metadaten sind permanent** | Name, Bild, NIP-05 und Bio werden an Relays veroeffentlicht und dauerhaft mit deinem npub verknuepft - und mit der Adresse, wenn du eine auf dein Profil stellst. | Pruefe dein Profil, bevor du die Adresse darauf stellst. |

**Trennung der Identitaeten**

Der Zahlungsschluessel ist schon von deinem Nostr-Schluessel getrennt. Fuer mehr Privatsphaere:

1. Stelle die Adresse nicht auf dein Profil; schicke sie nur den Leuten, die dich bezahlen.
2. Lege fuer eine andere Gruppe ein zweites Konto an, das du nie fuer soziale Notizen verwendest, und schalte dort Silent Payments ein. Es bekommt einen eigenen Zahlungsschluessel.
3. Verschiebe das Geld von beiden nicht an dieselbe Bitcoin-Adresse, denn das verbindet sie.

**Was du nicht rueckgaengig machen kannst**

Relays und Leute koennen eine Adresse behalten, nachdem du sie vom Profil genommen hast, und die aeltere Adresse laesst sich immer aus deinem npub berechnen. Geld, das an eine von beiden geht, kommt weiterhin bei dir an. Bewahre also jeden Zahlungsschluessel auf, den du benutzt hast.

---

## Kontakt

Nostr: [npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7](https://njump.me/npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7)
