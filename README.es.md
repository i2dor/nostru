# Nostru

Identidad Nostr. Bitcoin Silent Payments. Claves separadas.

> _"Nostru" es la palabra rumana para "nuestro" - tus claves, tu identidad._

Un cliente social Nostr construido como extension de navegador (Chrome MV3). Permite leer y escribir en la red Nostr, enviar zaps con un clic via NWC y, si lo activas, recibir Bitcoin mediante Silent Payments con una clave solo para pagos - todo sin salir del navegador.

---

## Que hace

| Funcion | Descripcion |
|---------|-------------|
| **Feed social** | Feed de inicio via modelo outbox de Nostr (NDK), con respuestas, reacciones, reposts, citas y zaps |
| **Perfiles** | Ver cualquier perfil Nostr, seguir/dejar de seguir, ver conteo de seguidores. En **Edit profile** subes tu avatar y tu banner desde el ordenador |
| **Fotos y videos** | Muestra publicaciones de fotos (NIP-68) y de video (NIP-71) en el feed, en los perfiles, en la busqueda y dentro de las citas, con titulo, descripcion y aviso de contenido. Si un archivo ya no esta, prueba los otros servidores. Tus respuestas son comentarios (NIP-22) |
| **Publicar fotos** | Agrega, pega o arrastra fotos a una nota o respuesta. El lugar, la hora y la camara se quitan del archivo. Con **Post** la foto va a varios servidores Blossom que tu eliges (kind 10063), y la nota nombra todas las copias (NIP-92) |
| **Publicar desde cualquier pagina** | Clic derecho en un texto marcado, un enlace, una foto o la pagina y elige **Post on Nostr with Nostru**. Va a una nota nueva con la direccion de la pagina, sin codigos de rastreo, y una foto trae su descripcion (texto alternativo). Un video va como enlace, en YouTube con el momento en que estabas. **Post** lo pulsas tu |
| **Busqueda** | Encuentra personas mientras escribes: por nombre, por direccion, como `name@nostru.net`, o por npub y nprofile. Primero salen las que sigues, luego tu red, luego las que tienen muchos seguidores. Busqueda de texto completo en publicaciones, articulos, fotos y videos, en relays publicos de busqueda. Filtros de autor, fecha, respuestas a alguien (**Replying to**) y tu red, y palabras que quieres excluir |
| **Reads, Media, descubrir** | **Reads** muestra solo articulos y **Media** solo fotos y videos, ambos de tu red. **Search**, antes de escribir, tiene **I am lucky**, que elige al azar una publicacion, un articulo o una persona de tu red mas amplia a quien no sigues. Tiene follow packs (NIP-51): lee lo que publica una lista de personas o siguelas juntas. Tambien tiene feeds: lo que mas le gusto a tu red en el ultimo dia, contado en tu dispositivo, y feeds hechos por servicios (NIP-90), pedidos sin tu nombre |
| **Fotos y videos** | En sus propias proporciones, varias una junto a otra. Un clic muestra la foto en toda la pantalla, el siguiente en su tamano o ampliada, y otro la cierra. Zoom con **+** y **-**, la rueda o dos dedos, arrastra para moverla y usa las flechas para la siguiente |
| **Comentarios en paginas web** | Pulsa **Turn it on** en **Comment on any web page**, encima del feed en el panel lateral; hasta entonces esta desactivado y Nostru no tiene acceso a los sitios. Desde entonces alli esta la linea **Comment on the open web page**, con el nombre de la pagina. Primero salen los comentarios de tu red y, mientras no haya ninguno, ves los de todos. Si alguien de tu red comento la pagina abierta (NIP-22), el icono muestra cuantos comentarios hay y el panel lateral los muestra; puedes responder o escribir el tuyo, y compartirlo tambien como nota. Los comentarios nuevos de todas las paginas se descargan antes y las direcciones se comparan en tu dispositivo, asi que los relays no saben que paginas visitas, solo aquellas cuyos comentarios abres o sobre las que escribes |
| **Autor de una pagina** | Encima de los comentarios de una pagina, Nostru dice si la pagina tiene una cuenta de Nostr y te deja seguir a su autor. Dice donde encontro la cuenta (en la pagina, en su direccion o nombrada por el sitio, NIP-05) y si el perfil nombra tambien el sitio. La pagina se lee en tu dispositivo; solo se pide el perfil a los relays despues de tu clic |
| **Subrayados** | Marca palabras en una pagina, clic derecho, **Post on Nostr with Nostru** y activa **Highlight it** (NIP-84). Lo que tu red subrayo en la pagina abierta se ve con **Show on the page** en el panel lateral, o Nostru lo colorea solo (desactivado al principio) |
| **Tu red** | El feed Global muestra a quienes sigues y a la gente cercana a ellos; **Everyone**, en el embudo, quita el filtro. Si todavia no sigues a nadie, muestra cuentas populares |
| **Filtros del feed** | El embudo encima del feed: elige que tipos de publicaciones muestran Following y Global, oculta publicaciones por palabras, frases o hashtags, y tapa, oculta o muestra las publicaciones sensibles (NSFW), segun las marcaron sus autores |
| **Escribir articulos** | Textos largos (NIP-23) con titulos, negrita, listas, citas, enlaces, codigo y fotos, con botones o como Markdown, con vista previa. Titulo, portada, resumen y temas. Se guardan cifrados en tu ordenador mientras escribes; puedes cambiar o borrar un articulo despues de publicarlo. **More**, **Write an article**. Las notas para ti tienen el mismo formato. Las publicaciones cortas siguen siendo texto simple, como en toda app de Nostr. En **Simple** no se ve |
| **Borradores y publicar mas tarde** | Guarda tantos borradores como quieras, con sus imagenes, cifrados en tu ordenador. Con **Same drafts on all your computers** en **Drafts** los tienes en todos, tambien los articulos: copias cifradas van a tus relays (NIP-37). O elige el dia y la hora de una publicacion: Nostru la firma al momento y la envia entonces, tambien con la cuenta bloqueada. Chrome tiene que estar abierto; si estaba cerrado, sale en el siguiente inicio, dentro de un dia |
| **Publicaciones de voz** | Graba hasta un minuto en una publicacion nueva o una respuesta (NIP-A0) y escuchala antes de publicar. Con texto es una publicacion normal que muestra cualquier app. Las voces de otros suenan en el feed y se cargan solo cuando pulsas **Play** |
| **Estado** | Una linea junto a tu nombre (NIP-38): lo que haces, lees o escuchas, con enlace y final si quieres. El estado de la gente que sigues aparece bajo su nombre en las publicaciones, y se puede apagar |
| **Encuestas** | Haz una pregunta con hasta 10 respuestas (NIP-88), abierta desde una hora hasta un mes o sin final, y vota en las encuestas de otros. Resultados de todos y solo de tu red, contados en tu dispositivo. Los votos son publicos |
| **Perfiles y publicaciones** | Perfiles con codigos QR para el npub, la direccion Lightning y la de Silent Payments. Un boton de color abre una publicacion nueva sobre casi cualquier pantalla |
| **Directos** | Mira los directos de tu red y de otros (NIP-53) en **Live**, buscalos, escribe en su chat y manda un zap al anfitrion. El video se ve en el panel, en un Chrome reciente, y empieza solo cuando pulsas **Watch**. O **haz tu propio directo**, con la camara, el microfono o tu pantalla: el video va directo de tu ordenador a un maximo de 8 personas a las que sigues o a las que dejas entrar cuando lo piden, sin servidor en medio (WebRTC). **Tell people** publica el enlace, los zaps salen en grande sobre el video y las reacciones no necesitan firma. Hasta 5 invitados salen en pantalla, como en una videoconferencia, y tu decides a quien se ve y se oye |
| **Insignias** | Los primeros usuarios de Nostru reciben insignias (NIP-58): **Last Block 2026**, **Genesis**, **The 100**, **Inner Circle** y **Bug Hunter**. Las da y las firma a mano quien hace Nostru, asi que nadie puede inventarse una. La mas rara aparece junto al nombre y todas en el perfil. La cuenta de Nostru, nostru@nostru.net, y la de quien lo hace tienen marcas propias. Las tuyas puedes quitartelas o mostrarlas tambien en otras apps |
| **Facturas Lightning** | Una factura en una publicacion o en un mensaje privado muestra el importe, para que es y hasta cuando se puede pagar. Pagala con la cartera conectada, tras un segundo clic, o con su codigo QR |
| **Listas privadas** | A quien silencias y lo que guardas solo lo ves tu (NIP-51, cifrado). Nostru tambien trae lo que cambiaste en otras apps |
| **Mensajes directos** | Mensajes privados NIP-17: los relays no ven quien los escribio, y van a los relays que eligio la otra persona (kind 10050). Antes de publicar tu propia lista, Nostru pregunta a cada relay si acepta mensajes para ti, porque muchos de pago los rechazan; **Check them** vuelve a preguntar. Los mensajes antiguos NIP-04 tambien funcionan; antes de empezar una conversacion asi, Nostru te dice que ven los relays. Tambien envia una publicacion a alguien, desde su menu **...**. Responde o reacciona a un mensaje concreto y envia GIFs; las reacciones viajan tan privadas como los mensajes. Los desconocidos esperan en **Message requests**, sin aviso. Grupos de hasta 10 personas ademas de ti, con nombre si quieres. Archivos de hasta 20 MB, cifrados en tu dispositivo (AES-GCM, kind 15) antes de ir, con una clave hecha solo para ese archivo, a servidores Blossom que aceptan archivos cifrados. **Notes to yourself** van solo a tus propios relays, con una copia cifrada en tu ordenador: etiquetas, fijado, listas de tareas, recordatorios, archivo y busqueda; guarda alli publicaciones, mensajes y paginas web, y ve tus notas sobre una pagina cuando la abres. Con **Same messages on all your computers**, debajo de las conversaciones, lo que lees, fijas, archivas o borras y tus enlaces a grupos es igual en todos tus ordenadores: copias cifradas van a tus relays (NIP-78) |
| **Billetera NWC** | Zaps Lightning con un clic via Nostr Wallet Connect; visualizacion de saldo |
| **Lista de bloqueo** | Las personas bloqueadas quedan en este ordenador |
| **Clave en el telefono** | Opcional: la clave secreta se queda en una app de firma como Amber (NIP-46, se escanea un codigo) y nunca entra en el navegador; lo que firmas se aprueba alli. Los mensajes privados tambien funcionan: el telefono los abre para Nostru cuando pulsas **Open my messages**. Silent Payments funciona con la clave de busqueda de otra billetera. Para una cuenta que ya esta en Nostru: **Settings**, **Account and keys**, **Move this key to your phone** |
| **Puente NIP-07** | Firma para aplicaciones web Nostr. Pregunta por sitio, por cuenta y por tipo de accion; en las acciones delicadas (perfil, lista de seguidos, borrados, relays, inicios de sesion, direccion de pago) pregunta siempre |
| **Silent Payments** | Desactivados por defecto. Al activarlos obtienes una direccion BIP-352 (`sp1...`) hecha con su propia clave de pago, separada de tu clave Nostr. Solo aparece en tu perfil si tu la pones ahi |
| **Escaneo de pagos** | Encuentra Silent Payments entrantes con un pequeno programa en tu ordenador (sin exposicion de claves en la nube) |
| **Barrido** | Construye y opcionalmente transmite una transaccion de barrido firmada completamente de forma local |
| **GIFs** | Clic derecho en un GIF de cualquier pagina, elige **Keep this GIF in Nostru** y usalo en publicaciones, respuestas y mensajes. La coleccion se queda en tu dispositivo y nadie sabe que buscas |
| **Emojis** | Un boton junto a los GIFs, en publicaciones, respuestas, comentarios en paginas y mensajes, con busqueda y los ultimos que usaste |
| **Cuanto ves** | Tres niveles: **Simple**, con el feed, las notificaciones, los mensajes y la busqueda; **Standard**, tambien con directos, notas, billetera y encuestas; **Nostr genius**, con todo a la vista. Una instalacion nueva empieza simple y ofrece mas tras unos dias de uso, contados solo en tu ordenador. Ningun nivel esconde nada del todo: el resto esta en **More**, y **Search** encuentra cada funcion por su nombre |
| **Tu aspecto** | Claro, oscuro, negro o como tu ordenador; seis colores, cuatro tamanos de texto y una vista compacta. El menu arriba, a la izquierda o a la derecha, y todo el ancho de una pestana. En una pestana, lo que abres queda al lado de la lista de la que vienes, y **Keep open** lo mantiene alli, por ejemplo un directo o tus notas, mientras sigues; **Two columns** en **Settings** lo desactiva. **Discreet mode** difumina mensajes e importes hasta que pasas el raton |
| **Notificaciones** | Mira cada 5 minutos, y enseguida mientras Nostru esta abierto, si hay respuestas, menciones, reacciones, zaps y mensajes privados. Muestra su numero en el icono de Nostru y un aviso emergente; ambos se pueden apagar en **Settings**, **Notifications** |

---

## Que NO hace

| Que | Por que |
|-----|---------|
| Guardar tu clave privada sin proteccion | Cada cuenta se guarda cifrada con su propia contrasena (NIP-49). La clave desbloqueada esta solo en `chrome.storage.session` (se borra al bloquear Nostru o cerrar el navegador) |
| Enviar tu clave de escaneo a ningun servidor | La clave privada de escaneo se deriva en memoria en la extension y se pasa unicamente al proceso nativo local via Chrome Native Messaging - nunca por la red |
| Crear una direccion de pago a partir de tu npub | Las versiones anteriores mostraban una para cada cuenta, sin preguntar a su dueno. Ahora un perfil muestra solo la direccion que su dueno publico |
| Transmitir transacciones automaticamente | La transmision es siempre una accion explicita del usuario mediante un boton dedicado |
| Recopilar telemetria | Cero analiticas, cero balizas, cero scripts de terceros |
| Usar escaneo en la nube | El escaneo se ejecuta localmente via `host.py` usando un servidor de indice configurado por el usuario solo para datos de bloques (tweaks), nunca para claves privadas |
| Exponer el historial de transacciones | Los outputs de Silent Payment son desvinculables en cadena; sin reutilizacion de xpub ni direcciones |

---

## Silent Payments: desactivados por defecto, con su propia clave

Una direccion Silent Payment (`sp1...`, BIP-352) es una sola direccion que puedes dar a todo el mundo. Cada pago llega a una direccion distinta en la blockchain, asi que nadie puede sumar lo que has recibido.

| En Nostru | Que significa |
|-----------|---------------|
| **Desactivados hasta que los actives** | Abre **Wallet**, luego **Silent Payments**, y pulsa **Turn on Silent Payments**. Hasta entonces Nostru no crea ninguna direccion de pago para ti. |
| **Una clave solo para pagos** | La clave de pago es aleatoria y no tiene relacion con tu clave Nostr. Nadie puede calcular esta direccion a partir de tu npub, y tu nsec por si solo no puede gastar el dinero. |
| **La guardas tu** | La clave de pago empieza por `nostrupay1`. **Ni tu nsec ni tu contrasena la recuperan.** Nostru muestra la direccion solo cuando pulsas **I saved it, show my address**. |
| **Tu decides quien la ve** | La direccion no esta en tu perfil hasta que pulsas **Put on my profile**. Entonces Nostru la publica como evento kind 30352 ([NIP-352](docs/nip-352.md)), y cualquiera que abra tu perfil puede pagarte. |
| **Puedes cambiarla** | **New address** crea una direccion nueva con su propia clave de pago; **Use a saved payment key** cambia a la direccion de una clave que tu pegas. Las claves anteriores se conservan, asi que sigues encontrando los pagos a las direcciones antiguas. |
| **La clave puede quedarse fuera** | **Use another wallet** usa la clave de busqueda (`spscan1...`, BIP-392) de otra billetera Silent Payments, por ejemplo en un telefono sin internet. Nostru encuentra los pagos y no puede gastarlos: solo esa billetera puede. Tambien funciona cuando tu clave Nostr esta en una app de firma. Con solo una direccion (`sp1...`), Nostru la muestra a otros y los pagos se buscan en esa billetera. |
| **Puedes parar** | **Remove from profile** quita la direccion del perfil y **Turn off** desactiva la funcion. Los relays y la gente pueden conservar una copia de la direccion, asi que aun puede llegar dinero alli. Nostru conserva las claves. |

Como se obtiene la direccion a partir de la clave de pago `d`, con `P = d * G` (Y par, segun BIP-340):

    ScanPub   = P + tagged_hash("nostr-sp/scan",  P_compressed) * G
    SpendPub  = P + tagged_hash("nostr-sp/spend", P_compressed) * G
    direccion = bech32m([0x00] + ScanPub_33 + SpendPub_33)      # sp1...

El evento publicado tambien contiene `P` (`payment_pubkey`). Con el, quien tenga la clave privada de escaneo puede calcular la clave de pago, asi que la clave de escaneo es tan delicada como la propia clave de pago.

### La direccion antigua, hecha con tu npub

Las primeras versiones de Nostru aplicaban la misma formula a la propia clave Nostr (Nostr Silent Payments, NSP). Cualquiera podia calcular esa direccion a partir de tu npub, sin preguntarte, y no podias evitarlo sin cambiar de npub. Nostru ya no la muestra ni la publica, pero dos cosas siguen siendo ciertas:

- **La direccion todavia se puede calcular.** Otras aplicaciones pueden mostrarla y alguien puede haberla guardado. El dinero enviado alli pertenece a quien tiene el nsec.
- **Puedes encontrar y mover ese dinero.** En **Wallet**, **Silent Payments**, elige **Old: from your npub** en **Look for payments to**. Las direcciones hechas con "Det." en versiones antiguas estan en la misma lista. Si Silent Payments esta desactivado, pulsa antes **Look for payments to an older address**.

Si queda una direccion antigua en tu perfil, la misma pantalla la muestra, con **Remove from profile**.

---

## Ventajas y desventajas

**Lo que ganas**

| | Por que importa |
|---|----------------|
| Tu consentimiento | Nadie obtiene una direccion de pago tuya si no la creas y la das tu. |
| Claves separadas | Un nsec robado no abre por si solo tus pagos, y puedes cambiar la clave de pago sin perder tu npub ni tus seguidores. |
| Sin vinculos on-chain | Varios pagos a la misma direccion producen outputs P2TR sin relacion. El analisis en cadena no puede agruparlos. |
| Sin custodio, sin canal | A diferencia de Lightning, no se requiere liquidez de canal ni nodo en linea. |

**Lo que cedes**

| | Por que importa |
|---|----------------|
| Una clave mas que guardar | Si pierdes la clave de pago y los datos del navegador, el dinero de esa direccion se pierde. |
| Alcance | Solo puede pagarte quien recibe la direccion de ti o la encuentra publicada. |
| Dinero no deseado | Con la direccion publica, cualquiera puede enviar dinero, tambien de origen ilegal, y no puedes rechazarlo. Tim Bouma llamo a esto **culpabilidad del receptor** (receiver culpability). |
| Deniabilidad del remitente | Si la direccion queda unida a tu nombre real, ahora o mas tarde, quien pago tambien queda unido a ti. Tim Bouma llamo a esto **trampa del donante** (donor entrapment). |
| Sensibilidad de la clave de escaneo | Quien consiga la clave de escaneo ve todos los pagos a esa direccion y a veces puede calcular la clave de pago. |
| Software local | Nostru necesita un proceso Python local (`host.py`) para escanear. Solo en el navegador no es posible sin enviar la clave de escaneo a un servidor. |
| Dependencia del servidor de indice | El escaneo requiere datos de tweak por bloque de un servidor de indice. El servidor por defecto ve tu IP y el rango de escaneo. Un servidor propio lo evita. |
| Bloque inicial | Si no sabes cuando diste la direccion por primera vez, el escaneo debe empezar antes y tarda mas. |

---

## Por que una extension y no un sitio web

El escaneo de Silent Payment requiere una clave privada de escaneo tan delicada como la propia clave de pago. Un sitio web - incluso uno servido sobre HTTPS o desde localhost - no puede manejar esto de forma segura. Una extension de navegador si puede.

| Capacidad | Extension | Sitio web |
|-----------|-----------|-----------|
| Almacenamiento de claves en memoria inaccesible para scripts de pagina | `chrome.storage.session` | Sin equivalente; las variables JS son alcanzables por cualquier script inyectado |
| Comunicacion con un proceso nativo local | `chrome.runtime.connectNative()` | No disponible - esta API es solo para extensiones |
| Inyectar un firmante NIP-07 en cada pagina | Content scripts con acceso al mundo `MAIN` | Requeriria una extension de navegador igualmente |
| Ejecutar tareas en segundo plano sin pestaña visible | Service worker + `chrome.alarms` | Requiere servidor o pestaña siempre abierta |
| Panel lateral junto a cualquier pagina web | `chrome.sidePanel` | Imposible sin una extension |
| Permisos para usar la clave, por sitio, cuenta y accion | Almacen propio de permisos en la extension | Sin equivalente estandar |

**El bloqueador critico para un sitio web que escanea Silent Payments es Native Messaging.** `chrome.runtime.connectNative()` solo es invocable desde service workers de extension y paginas de extension - no desde ningun origen web, ni siquiera `localhost`. No hay solucion alternativa.

Sin Native Messaging, un sitio web que escanee Silent Payments tiene exactamente dos opciones:

1. **Enviar la clave de escaneo a un servidor.** La clave privada de escaneo es `clave de pago + tagged_hash(...)` - quien la tenga puede monitorear cada output de Silent Payment dirigido a ti, para siempre. Darla a un servidor convierte un protocolo de pago que preserva la privacidad en una herramienta de vigilancia.

2. **Escanear en la pestaña del navegador con JavaScript.** El escaneo BIP-352 requiere multiplicacion escalar secp256k1 para cada transaccion en cada bloque desde la altura de nacimiento. Para transacciones tipicas de red (miles de transacciones por bloque, cientos de bloques a escanear), esto tomaria horas en una pestaña del navegador - y se detendria en el momento en que la pestaña se cerrara.

El modelo de extension resuelve ambos problemas limpiamente:

- El service worker en segundo plano deriva `scan_priv` en memoria desde la clave de pago, que solo puede leer mientras la cuenta esta desbloqueada.
- Pasa la clave directamente al proceso local `host.py` via una tuberia Unix (Chrome Native Messaging). La tuberia es privada para el par de procesos del SO.
- `host.py` realiza el computo ECDH localmente, consulta solo los datos de tweak por bloque (no la clave) del servidor de indice, y devuelve solo los UTXOs coincidentes.
- La clave de escaneo nunca se escribe en ninguna parte. Si el navegador se cierra a mitad del escaneo, desaparece. La excepcion es la clave que pegas de otra billetera: se guarda cifrada.

Esto solo es posible porque la extension tiene `chrome.runtime.connectNative()`. Un sitio web, una PWA y una aplicacion web local servida desde `file://` o `localhost` carecen de esta capacidad.

---

## Por que Nostru es una novedad absoluta

**Ninguna extension de navegador habia combinado nunca una identidad social Nostr con Bitcoin Silent Payments.**

Que lo hace diferente:

1. **Una identidad, dos claves.** Tu clave Nostr dice quien eres. Una clave de pago separada recibe el dinero. El unico vinculo entre ellas es la direccion que decides publicar, firmada con tu clave Nostr, y puedes cambiarla o quitarla del perfil.

2. **Cualquiera puede pagarte en privado, si tu quieres.** Con la direccion en tu perfil, cualquier billetera compatible con BIP-352 puede pagarte, y nada en la blockchain une dos pagos hacia ti.

3. **La clave de escaneo nunca sale de tu dispositivo.** El service worker en segundo plano la deriva en memoria desde la clave de pago y la pasa directamente a un proceso Python local (`host.py`) a traves de una tuberia Unix (Chrome Native Messaging). La clave de escaneo nunca se escribe en disco, nunca se registra, nunca se envia por red.

4. **No se requiere nodo blockchain.** El escaneo usa un servidor de indice ligero (configurable por el usuario) que proporciona tweaks precomputados por transaccion. El host local verifica la coincidencia criptografica y solo reporta los UTXOs que te pertenecen.

5. **Barrido completo sin firma de terceros.** El host local construye y firma la transaccion de barrido BIP-341 P2TR completamente en Python usando cero dependencias externas. La extension recibe la transaccion sin procesar y te permite transmitirla o copiarla para envio manual.

La combinacion - descubrimiento social via Nostr + pagos entrantes silenciosos + firma solo local - nunca habia existido en una sola extension de navegador.

---

## Creditos

La idea de mapear identidades Nostr a direcciones Bitcoin Silent Payment fue articulada por **Tim Bouma** (GitHub: trbouma, Nostr: @trbouma). Su nota sobre culpabilidad del receptor y trampa del donante en NSP (https://gist.github.com/trbouma/77648ebe1005b181b67d1c4b42c7f31d) es el fundamento intelectual de este proyecto: identifico tanto el poder del mapeo (cada npub ya es un receptor Bitcoin) como su tension sin resolver (consentimiento, culpabilidad, trampa). Nostru empezo como una implementacion de esa idea. Su respuesta a la cuestion del consentimiento es una clave de pago separada, desactivada hasta que tu la actives; su respuesta a la exposicion de la clave de escaneo es un programa local que hace el escaneo.

---

## Estandares propuestos

- [NIP-352](docs/nip-352.md) — *Bitcoin Silent Payment Address* — un evento Nostr direccionable (kind:30352) que publica una direccion BIP-352 Silent Payment bajo tu identidad Nostr, sin vincular criptograficamente la direccion a la clave Nostr. Puedes cambiar la direccion o quitarla. Es la unica direccion de pago que Nostru muestra en un perfil. El otro enfoque es NSP (PR [#2355](https://github.com/nostr-protocol/nips/pull/2355)), que calcula una direccion a partir de cualquier npub; Nostru lo uso en sus primeras versiones y ahora solo busca el dinero enviado a esas direcciones.

---

## Arquitectura

```
Navegador (Chrome MV3)
  sidepanel.html          <- Interfaz React
      WalletScreen        <- NWC + Silent Payments
      ProfileView         <- muestra la direccion sp1 publicada en el perfil
  background.ts           <- service worker
      Puente NIP-07       <- firma para aplicaciones web, pregunta por sitio, cuenta, accion
      Sondeo notificaciones <- DMs, zaps, menciones
      Manejador SP        <- deriva claves en memoria, llama al host nativo
         |
         | Chrome Native Messaging (stdin/stdout, prefijo longitud LE 4 bytes)
         v
  host.py (proceso local, sin acceso de red a claves)
      identify            <- verificacion de version y capacidades
      scan                <- escaneo ECDH BIP-352 sobre tweaks del servidor de indice
      sweep               <- construccion de tx BIP-341 P2TR + firma Schnorr
```

---

## Silent Payments - Como usar

### Paso 1 - Instalar el host nativo

La logica de escaneo y firma se ejecuta como script Python local. No tiene dependencias externas (stdlib pura Python 3.9+).

```bash
git clone https://github.com/i2dor/nostru
cd nostru/tools/nostru-sp
python3 install.py --extension-id=<TU_ID_DE_EXTENSION>
```

Si instalaste el programa auxiliar con Nostru 0.1.0 o anterior, descarga el codigo nuevo (`git pull`) y ejecuta otra vez el ultimo comando: las versiones anteriores no podian buscar con el servidor por defecto y la red rechazaba sus transacciones de barrido.

Encuentra tu ID de extension en `chrome://extensions` (activa el modo desarrollador). La pantalla Wallet tambien lo muestra, con el comando completo, cuando Silent Payments esta activado.

Para verificar la instalacion:

```bash
python3 install.py --verify
```

Para desinstalar:

```bash
python3 install.py --uninstall
```

### Paso 2 - Activar Silent Payments

Desbloquea Nostru, abre **Wallet** y luego **Silent Payments**.

1. Pulsa **Turn on Silent Payments**. Si ya guardaste una clave de pago, pulsa **I already have a payment key** y pegala.
2. En el recuadro **Save your payment key first**, pulsa **Show** o **Copy payment key** y guarda la clave donde guardas tu nsec.
3. Pulsa **I saved it, show my address**.

Para volver a ver la clave mas tarde, pulsa **Payment key**. Si antes usaste otras claves, el boton se llama **Payment keys** y las muestra todas.

### Paso 3 - Escanear pagos

En **Wallet**, **Silent Payments**, elige la direccion en **Look for payments to**. **Birthday height** es el bloque donde empieza la busqueda: dejalo vacio para una direccion creada aqui por Nostru, que conoce el dia y empieza un dia antes. Para cualquier otra direccion, rellenalo (**Find it for me** lo estima por tu publicacion mas antigua). Deja **Tip height (opt)** vacio para buscar hasta el bloque mas nuevo; Nostru pregunta su numero al endpoint Esplora. Luego elige un metodo:

| Metodo | Campo | Boton |
|---------|-------|-------|
| **Indice SP** (por defecto) | SP index server | **Scan for payments** |
| **Esplora** | Esplora endpoint (max. 20 bloques) | **Scan via Esplora** |
| **Una transaccion** | txid | **Check tx** |

Un pago nuevo aparece tras su primera confirmacion. Para verlo antes, usa **Check tx** con el ID de la transaccion.

En todos, el host local realiza ECDH con tu clave de escaneo. Ningun dato de clave privada sale de tu dispositivo. Ver [Backends de escaneo](#backends-de-escaneo) para mas detalles.

### Paso 4 - Barrer

Una vez encontrados los UTXOs, introduce una direccion Bitcoin de destino y una tasa de comision (sat/vB), luego haz clic en **Build sweep transaction**. El host local:

1. Deriva el escalar de gasto por output (`b_spend + t_k mod n`)
2. Calcula el sighash BIP-341 para cada input
3. Firma con BIP-340 Schnorr usando un valor aux aleatorio
4. Devuelve la transaccion sin procesar serializada

Luego puedes:
- **Copy raw TX** - pegar en cualquier herramienta de transmision Bitcoin
- **Broadcast** - envia directamente a mempool.space/api/tx

---

## Compartir tu direccion

Envia tu direccion `sp1...` a quienes deban pagarte, o pulsa **Put on my profile** para que la encuentre cualquiera que abra tu perfil. Otros perfiles muestran una direccion Silent Payment solo si su dueno publico una.

Los remitentes usan cualquier billetera compatible con BIP-352; no necesitan saber nada sobre Nostr.

---

## Prueba con una cuenta desechable

La forma mas segura de verificar el flujo completo (recibir, escanear, barrer) sin arriesgar fondos reales ni vincular con tu identidad principal.

### Lo que necesitas

- Nostru instalado y el host nativo configurado (ver Paso 1 arriba)
- Una billetera compatible con BIP-352 para enviar (por ejemplo Cake Wallet o Wasabi Wallet)
- Una pequena cantidad de Bitcoin mainnet (1000-5000 sat; por encima del limite de polvo)

Testnet no se recomienda - el indice por defecto cubre solo mainnet.

### Paso a paso

**1. Crear una cuenta desechable**

En Nostru, abre el menu de cuentas, pulsa **Add account** y crea una cuenta nueva. NO publiques nada desde ella. Anota la altura de bloque actual - este es tu birthday height.

**2. Activar Silent Payments**

Haz el [Paso 2](#paso-2---activar-silent-payments) con la cuenta desechable y guarda su clave de pago.

**3. Copiar la direccion**

Pulsa **Copy** junto a la direccion `sp1...`. No la pongas en el perfil.

**4. Enviar a la direccion SP**

Desde una billetera compatible con BIP-352, envia a la direccion `sp1...`. Anota:
- El ID de transaccion (txid)
- La altura de bloque en que se confirmo

**5. Escanear**

En la pantalla Wallet, pon **Birthday height** en la altura del bloque del paso 1 y **Tip height (opt)** en el bloque actual. Haz clic en **Scan for payments** (usa el indice SP por defecto). Si el indice no esta disponible, usa **Check tx** con el txid o **Scan via Esplora** — ver [Backends de escaneo](#backends-de-escaneo).

**6. Barrer**

Introduce una direccion de tu propia billetera que empiece por `bc1` y una tasa de comision, luego haz clic en **Build sweep transaction**. Copia o transmite la transaccion.

### Que demuestra una prueba exitosa

| Verificacion | Lo que valida |
|-------------|--------------|
| Nostru muestra la direccion sp1 | La clave de pago se creo, se guardo y se convirtio en una direccion |
| Remitente usa billetera BIP-352 estandar | Las direcciones sp1 de Nostru son compatibles con el ecosistema |
| El escaneo encuentra el UTXO | ECDH del host nativo, consulta al servidor de indice y derivacion de claves funcionan de extremo a extremo |
| El barrido se confirma | La firma BIP-341 P2TR y la firma Schnorr son correctas |

Conserva la clave de pago de la cuenta desechable hasta haber movido el dinero.

---

## Backends de escaneo

Dos metodos encuentran Silent Payments entrantes en un rango de bloques, y **Check tx** revisa una sola transaccion, leida de mempool.space. En todos, la clave privada de escaneo permanece en tu dispositivo.

| Backend | Protocolo | Ideal para |
|---------|-----------|-----------|
| **Indice SP** | REST HTTP | Por defecto; rapido; requiere servidor de indice BIP-352 |
| **Esplora** | REST HTTP | Sin indice dedicado; descarga bloques en bruto localmente; max. 20 bloques por escaneo |

### Indice SP

Por defecto: `https://silentpayments.dev/blindbit/mainnet`. Sirve cualquier servidor con la API v1 de BlindBit oracle, por ejemplo `https://bitview.space/blindbit/mainnet` o [uno propio](https://github.com/setavenger/blindbit-oracle). Por cada bloque el servidor devuelve los tweaks precomputados `input_hash × A_sum` y un filtro de las salidas nuevas (BIP-158); el host local hace el ECDH y pide las salidas de un bloque solo cuando el filtro indica que puede haber un pago. No aparecen los pagos de menos de 600 sat. El dinero que ya se movio aparece solo si marcas **Also show payments that you already moved**, y entonces tarda mas: un bloque que puede tener un pago se lee entero del explorador de bloques (por defecto `https://mempool.space`).

**Privacidad:** el servidor de indice ve tu IP, el rango de escaneo (nacimiento a punta) y los bloques cuyas salidas pides, lo que indica que ahi puede haber un pago para ti. No ve tu clave de escaneo ni cual es tu salida.

### Esplora

Descarga transacciones en bruto de una API Esplora publica o autoalojada (`https://mempool.space` por defecto) y calcula tweaks localmente. No requiere indice SP dedicado. Limitado a 20 bloques por escaneo.

---

## Configuracion de relays

Los relays predeterminados estan listados en `src/core/ndk/config.ts`. Cada cuenta tiene sus propios relays. Puedes agregarlos o eliminarlos desde Configuracion, o usar la lista que la cuenta ya tiene en Nostr (NIP-65). Los cambios surten efecto de inmediato.

---

## Permisos

| Permiso | Por que |
|---------|---------|
| `storage` | Guardar cuentas, relays, bloqueos, silencios, URI NWC |
| `sidePanel` | Abrir en el panel lateral del navegador |
| `nativeMessaging` | Conectar al host local `nostru.sp` para escaneo/barrido Silent Payment |
| `notifications` | Notificaciones del sistema para menciones, zaps y DMs |
| `alarms` | Sondeo en segundo plano cada 5 minutos |
| `scripting` | Poner el codigo de inicio de sesion en las paginas, solo mientras **Sign in to websites with Nostru** esta activado. Leer la descripcion de una foto o el momento de un video que eliges con **Post on Nostr with Nostru**. Buscar la cuenta de Nostr de la pagina cuyos comentarios abres |
| `contextMenus` | La entrada **Post on Nostr with Nostru** en el menu del clic derecho. No da acceso a las paginas |
| `idle` | Bloquear Nostru cuando nadie usa el ordenador |
| `activeTab` | Leer la descripcion de la foto en la que haces clic derecho, solo en esa pagina y solo despues del clic |
| `https://*/*`, `http://*/*` (opcional) | **No existe al instalar Nostru.** Chrome te pregunta cuando activas **Sign in to websites with Nostru** o **Comments on web pages**, y el acceso se devuelve cuando los dos estan apagados. Solo para GitHub cuando pulsas **Update**, y para un solo servidor que sin el no responde a un zap o no da una foto |

---

## Compilar desde codigo fuente

```bash
npm ci
npm run build        # produccion -> dist/chrome-mv3/
npm run dev          # modo dev con HMR
npm test             # tests unitarios vitest
```

Carga `dist/chrome-mv3/` como extension sin empaquetar en Chrome.

**Primeros pasos.** Tras la instalacion, Nostru abre una sola vez una pagina de bienvenida: fija el icono, pulsalo y crea una cuenta o importa tu clave. A una cuenta nueva se le proponen personas para seguir: el autor de Nostru, una cuenta que esa persona recomienda y cuentas elegidas al azar entre las que siguen varias personas conocidas. Nadie queda elegido por ti. Para abrir Nostru en una pestana en vez del panel lateral, usa **Settings**, **Appearance**, **Open Nostru in**.

---

## Notas de seguridad

- **El nsec nunca pasa por la red.** Cada cuenta se guarda cifrada con su propia contrasena (NIP-49, `ncryptsec`). La clave desbloqueada esta en `chrome.storage.session` (solo memoria, se borra al bloquear Nostru o cerrar el navegador).
- **Los sitios web se quedan fuera hasta que los dejes entrar.** Ninguna pagina contiene codigo de Nostru hasta que activas **Settings**, **Web pages**, **Connected sites**, **Sign in to websites with Nostru**. Despues, cada sitio aun te pregunta.
- **Nostru se bloquea solo** tras 15 minutos sin uso y cuando se bloquea la pantalla del ordenador. El tiempo se cambia en **Settings**, **Account and keys**, **Lock Nostru after**. Una busqueda de pagos en curso puede terminar primero.
- **El enlace de la billetera se guarda cifrado** con una clave hecha a partir de tu nsec, asi que solo se abre mientras la cuenta esta desbloqueada.
- **La clave de pago se guarda cifrada** (AES-GCM, con una clave hecha a partir de tu nsec), asi que solo se abre mientras la cuenta esta desbloqueada. En otro ordenador el nsec no la recupera: necesitas el texto `nostrupay1...` que guardaste.
- **scan_priv y spend_priv se derivan bajo demanda** y se pasan unicamente al host nativo via stdin. Nunca se escriben en disco, nunca se registran, nunca se incluyen en ninguna solicitud de red.
- **El host nativo esta en sandbox.** Chrome Native Messaging limita al host a comunicarse unicamente con extensiones que listen su nombre en `allowed_origins`. La ruta del binario del host y el ID de extension permitido se establecen en el momento de la instalacion.
- **El archivo de ajustes no contiene secretos.** **Export settings** guarda tus opciones, relays y listas de bloqueados, silenciados, guardados y fijados. Las claves, las contrasenas, el enlace de la billetera y los permisos de los sitios nunca estan en el.
- **No hay secretos en este repositorio.** Los documentos de configuracion usan marcadores de posicion; los tests usan claves de prueba generadas.
- **La desvinculabilidad de outputs BIP-352** significa que incluso si el servidor de indice se ve comprometido, solo aprende que alguien escaneo un rango de bloques - no que outputs te pertenecen, porque el paso ECDH ocurre localmente.

---

## Como no doxxearte a ti mismo

Silent Payments rompen el analisis en cadena: dos pagos a la misma direccion producen outputs sin relacion en la blockchain. Pero una direccion en tu perfil es publica. Quien la encuentra alli sabe que te esta pagando *a ti* y puede guardarla todo el tiempo que quiera.

Estos son los riesgos practicos y que hacer ante cada uno:

| Riesgo | Que se filtra | Medida |
|--------|--------------|--------|
| **Direccion en el perfil** | Aparece junto a tu nombre, tu foto y tu dominio NIP-05. | Pulsa **Put on my profile** solo si quieres eso. Si no, envia la direccion directamente a quienes te pagan. |
| **Direccion antigua, del npub** | Cualquiera puede calcularla todavia, asi que el dinero enviado alli queda unido a tu npub. | Da solo la direccion nueva. |
| **Exposicion de IP en relays** | Cada relay registra tu IP junto a tu npub. Varios operadores pueden correlacionarte entre sesiones. | Enruta el trafico de relay a traves de Tor o una VPN. |
| **Servidor de indice SP** | El servidor de indice (por defecto: silentpayments.dev) ve tu IP, tu rango de escaneo (bloque inicial hasta la punta) y en que bloques puede haber un pago para ti. No ve tu clave privada ni que UTXOs te pertenecen. | Aloja tu propio indice o enruta las solicitudes a traves de Tor. Establece una URL de servidor personalizada en la pantalla de Wallet. |
| **Difusion y consulta de transacciones** | **Broadcast**, **Check tx**, **Find it for me** y un **Birthday height** vacio preguntan a mempool.space, que ve tu IP y la transaccion o el bloque consultado. | Usa tu propio nodo Bitcoin o copia la TX en bruto y enviala a traves de Tor con una herramienta separada. |
| **Busqueda** | Los relays de busqueda y, para los nombres, el servidor de busqueda de Primal ven tu IP y las palabras que buscas, tambien el comienzo de un nombre mientras escribes. | Usa Tor o una VPN, o no busques cosas privadas. |
| **NWC URI** | Tu URI `nostrwalletconnect://` es una credencial de portador. Quien la obtenga puede vaciar tu wallet hasta el limite de gasto configurado. | Nunca la publiques, hagas captura de pantalla ni la pegues en un documento compartido. Tratala con el mismo cuidado que tu nsec. |
| **Metadatos kind:0 son permanentes** | Nombre, imagen, NIP-05 y bio se publican en relays y quedan permanentemente vinculados a tu npub - y a la direccion, si pones una en tu perfil. | Revisa tu perfil antes de poner la direccion en el. |

**Separacion de identidades**

La clave de pago ya esta separada de tu clave Nostr. Para mayor privacidad:

1. No pongas la direccion en tu perfil; enviala solo a quienes te pagan.
2. Para otro grupo de personas, crea una segunda cuenta que nunca uses para notas sociales y activa alli Silent Payments. Tendra su propia clave de pago.
3. No muevas el dinero de ambas a la misma direccion Bitcoin, porque eso las une.

**Lo que no puedes deshacer**

Los relays y la gente pueden conservar una direccion despues de que la quites del perfil, y la direccion antigua siempre se puede calcular a partir de tu npub. El dinero enviado a cualquiera de las dos te sigue llegando, asi que conserva todas las claves de pago que hayas usado.

---

## Contacto

Nostr: [npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7](https://njump.me/npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7)
