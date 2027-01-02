# Nostru

Identidade Nostr. Bitcoin Silent Payments. Chaves separadas.

> _"Nostru" e a palavra romena para "nosso" - suas chaves, sua identidade._

Um cliente social Nostr construido como extensao de navegador (Chrome MV3). Permite ler e escrever na rede Nostr, enviar zaps com um clique via NWC e, se voce ativar, receber Bitcoin atraves de Silent Payments com uma chave so para pagamentos - tudo sem sair do navegador.

---

## O que faz

| Funcao | Descricao |
|--------|-----------|
| **Feed social** | Feed inicial via modelo outbox do Nostr (NDK), com respostas, reacoes, reposts, citacoes e zaps |
| **Perfis** | Ver qualquer perfil Nostr, seguir/deixar de seguir, ver contagem de seguidores. Em **Edit profile** envias o teu avatar e o teu banner a partir do computador |
| **Fotos e videos** | Mostra publicacoes de fotos (NIP-68) e de video (NIP-71) no feed, nos perfis, na pesquisa e dentro das citacoes, com titulo, descricao e aviso de conteudo. Se um arquivo sumiu, tenta os outros servidores. Suas respostas sao comentarios (NIP-22) |
| **Publicar fotos** | Adicione, cole ou arraste fotos para uma nota ou resposta. O lugar, a hora e a camera sao retirados do arquivo. Com **Post** a foto vai para varios servidores Blossom que voce escolhe (kind 10063), e a nota nomeia todas as copias (NIP-92) |
| **Publicar de qualquer pagina** | Clique com o botao direito em um texto marcado, um link, uma foto ou na pagina e escolha **Post on Nostr with Nostru**. Vai para uma nota nova com o endereco da pagina, sem codigos de rastreamento, e uma foto traz a sua descricao (texto alternativo). Um video vai como link, no YouTube com o momento em que voce estava. **Post** voce mesmo aperta |
| **Pesquisa** | Encontra pessoas enquanto voce digita: pelo nome, por um endereco como `name@nostru.net`, ou por npub e nprofile. Primeiro vem quem voce segue, depois a sua rede, depois quem tem muitos seguidores. Pesquisa de texto completo em publicacoes, artigos, fotos e videos, em relays publicos de pesquisa. Filtros de autor, data, respostas a alguem (**Replying to**) e sua rede, e palavras que voce quer excluir |
| **Reads, Media, descobrir** | **Reads** mostra so artigos e **Media** so fotos e videos, os dois da sua rede. **Search**, antes de voce digitar, tem **I am lucky**, que escolhe ao acaso uma publicacao, um artigo ou uma pessoa da sua rede mais ampla que voce nao segue. Tem follow packs (NIP-51): leia o que uma lista de pessoas publica ou siga todas juntas. Tambem tem feeds: o que sua rede mais curtiu no ultimo dia, contado no seu dispositivo, e feeds feitos por servicos (NIP-90), pedidos sem o seu nome |
| **Fotos e videos** | Nas suas proprias proporcoes, varias lado a lado. Um clique mostra a foto na tela inteira, o seguinte no tamanho dela ou ampliada, e mais um a fecha. Zoom com **+** e **-**, a roda ou dois dedos, arraste para mover e use as setas para a proxima |
| **Comentarios em paginas web** | Aperte **Turn it on** em **Comment on any web page**, acima do feed no painel lateral; ate la fica desativado e o Nostru nao tem acesso aos sites. Depois disso fica ali a linha **Comment on the open web page**, com o nome da pagina. Primeiro vem os comentarios da sua rede e, enquanto nao houver nenhum, voce ve os de todos. Se alguem da sua rede comentou a pagina aberta (NIP-22), o icone mostra quantos comentarios ha e o painel lateral os mostra; voce pode responder ou escrever o seu, e compartilha-lo tambem como nota. Os comentarios novos de todas as paginas sao baixados antes e os enderecos sao comparados no seu dispositivo, entao os relays nao sabem quais paginas voce visita, so aquelas cujos comentarios voce abre ou sobre as quais escreve |
| **Autor de uma pagina** | Acima dos comentarios de uma pagina, o Nostru diz se a pagina tem uma conta Nostr e deixa voce seguir o autor. Diz onde encontrou a conta (na pagina, no endereco dela ou indicada pelo site, NIP-05) e se o perfil tambem indica o site. A pagina e lida no seu dispositivo; os relays so recebem o pedido do perfil depois do seu clique |
| **Destaques** | Marque palavras em uma pagina, clique com o botao direito, **Post on Nostr with Nostru** e ative **Highlight it** (NIP-84). O que a sua rede destacou na pagina aberta aparece com **Show on the page** no painel lateral, ou o Nostru colore sozinho (desativado no inicio) |
| **Sua rede** | O feed Global mostra quem voce segue e as pessoas proximas delas; **Everyone**, no funil, desliga o filtro. Se voce ainda nao segue ninguem, mostra contas populares |
| **Filtros do feed** | O funil acima do feed: escolha que tipos de publicacoes Following e Global mostram, esconda publicacoes por palavras, frases ou hashtags, e cubra, esconda ou mostre as publicacoes sensiveis (NSFW), como os autores as marcaram |
| **Escrever artigos** | Textos longos (NIP-23) com titulos, negrito, listas, citacoes, links, codigo e fotos, por botoes ou como Markdown, com pre-visualizacao. Titulo, capa, resumo e temas. Guardados cifrados no seu computador enquanto voce escreve; voce pode mudar ou apagar um artigo depois de publicado. **More**, **Write an article**. As notas para voce tem a mesma formatacao. As publicacoes curtas continuam texto simples, como em todo app Nostr. Em **Simple** nao aparece |
| **Rascunhos e publicar mais tarde** | Guarde quantos rascunhos quiser, com as suas imagens, cifrados no seu computador. Com **Same drafts on all your computers** em **Drafts** voce os tem em todos, tambem os artigos: copias cifradas vao para os seus relays (NIP-37). Ou escolha o dia e a hora de uma publicacao: o Nostru assina-a logo e envia-a nessa altura, tambem com a conta bloqueada. O Chrome tem de estar aberto; se estava fechado, ela sai no arranque seguinte, dentro de um dia |
| **Publicacoes de voz** | Grave ate um minuto em uma publicacao nova ou resposta (NIP-A0) e ouca antes de publicar. Com texto e uma publicacao normal que qualquer app mostra. As vozes dos outros tocam no feed e so carregam quando voce aperta **Play** |
| **Status** | Uma linha ao lado do seu nome (NIP-38): o que voce faz, le ou ouve, com link e fim se quiser. O status das pessoas que voce segue aparece embaixo do nome delas nas publicacoes, e isso pode ser desligado |
| **Enquetes** | Faca uma pergunta com ate 10 respostas (NIP-88), aberta de uma hora ate um mes ou sem fim, e vote nas enquetes dos outros. Resultados de todos e so da sua rede, contados no seu dispositivo. Os votos sao publicos |
| **Perfis e publicacoes** | Perfis com codigos QR para o npub, o endereco Lightning e o de Silent Payments. Um botao colorido abre uma nova publicacao sobre quase qualquer tela |
| **Lives** | Assista as lives da sua rede e de outros (NIP-53) em **Live**, faca buscas nelas, escreva no chat e mande um zap para o anfitriao. O video passa no painel, em um Chrome recente, e so comeca quando voce aperta **Watch**. Ou **faca a sua live**, com a camera, o microfone ou a sua tela: o video vai direto do seu computador para ate 8 pessoas que voce segue ou que voce deixa entrar quando pedem, sem servidor no meio (WebRTC). **Tell people** publica o link, os zaps aparecem grandes sobre o video e as reacoes nao precisam de assinatura. Ate 5 convidados entram na tela, como numa videoconferencia, e voce decide quem aparece e quem e ouvido |
| **Insignias** | Os primeiros usuarios do Nostru recebem insignias (NIP-58): **Last Block 2026**, **Genesis**, **The 100**, **Inner Circle** e **Bug Hunter**. Quem faz o Nostru as da e assina a mao, entao ninguem pode inventar uma. A mais rara aparece ao lado do nome e todas no perfil. A conta do Nostru, nostru@nostru.net, e a de quem o faz tem marcas proprias. As suas voce pode tirar ou mostrar tambem em outros apps |
| **Faturas Lightning** | Uma fatura em uma publicacao ou mensagem privada mostra o valor, para que serve e ate quando pode ser paga. Pague pela carteira conectada, depois de um segundo clique, ou com o codigo QR |
| **Listas privadas** | Quem voce silencia e o que salva so voce ve (NIP-51, criptografado). O Nostru tambem traz o que voce mudou em outros apps |
| **Mensagens diretas** | Mensagens privadas NIP-17: os relays nao veem quem as escreveu, e elas vao para os relays que a outra pessoa escolheu (kind 10050). Antes de publicar a sua propria lista, o Nostru pergunta a cada relay se ele aceita mensagens para voce, porque muitos pagos as recusam; **Check them** pergunta de novo. As mensagens antigas NIP-04 tambem funcionam; antes de comecar uma conversa assim, o Nostru diz o que os relays veem. Tambem envia uma publicacao a alguem, pelo menu **...** dela. Responda ou reaja a uma mensagem especifica e envie GIFs; as reacoes viajam tao privadas quanto as mensagens. Desconhecidos esperam em **Message requests**, sem notificacao. Grupos de ate 10 pessoas alem de voce, com nome se quiser. Arquivos de ate 20 MB, cifrados no seu dispositivo (AES-GCM, kind 15) antes de irem, com uma chave feita so para esse arquivo, para servidores Blossom que aceitam arquivos cifrados. **Notes to yourself** vao so para os seus proprios relays, com uma copia cifrada no seu computador: etiquetas, fixacao, listas de tarefas, lembretes, arquivo e busca; salve la publicacoes, mensagens e paginas web, e veja as suas notas sobre uma pagina quando a abre. Com **Same messages on all your computers**, abaixo das conversas, o que voce le, fixa, arquiva ou apaga e os seus links de grupos ficam iguais em todos os computadores: copias cifradas vao para os seus relays (NIP-78) |
| **Carteira NWC** | Zaps Lightning com um clique via Nostr Wallet Connect; visualizacao de saldo |
| **Lista de bloqueio** | As pessoas bloqueadas ficam neste computador |
| **Chave no celular** | Opcional: a chave secreta fica em um app de assinatura como o Amber (NIP-46, escaneie um codigo) e nunca entra no navegador; o que voce assina e aprovado la. Mensagens privadas tambem funcionam: o celular as abre para o Nostru quando voce clica em **Open my messages**. Silent Payments funcionam com a chave de busca de outra carteira. Para uma conta que ja esta no Nostru: **Settings**, **Account and keys**, **Move this key to your phone** |
| **Bridge NIP-07** | Assina para aplicativos web Nostr. Pergunta por site, por conta e por tipo de acao; nas acoes sensiveis (perfil, lista de seguidos, exclusoes, relays, logins, endereco de pagamento) pergunta sempre |
| **Silent Payments** | Desligados por padrao. Ao ligar, voce recebe um endereco BIP-352 (`sp1...`) feito com uma chave de pagamento propria, separada da sua chave Nostr. So aparece no perfil se voce o colocar la |
| **Varredura de pagamentos** | Encontra Silent Payments recebidos com um pequeno programa no seu computador (sem exposicao de chaves na nuvem) |
| **Sweep** | Constroi e opcionalmente transmite uma transacao de sweep assinada completamente de forma local |
| **GIFs** | Clique com o botao direito em um GIF de qualquer pagina, escolha **Keep this GIF in Nostru** e use em publicacoes, respostas e mensagens. A colecao fica no seu dispositivo e ninguem sabe o que voce procura |
| **Emojis** | Um botao ao lado dos GIFs, em publicacoes, respostas, comentarios em paginas e mensagens, com busca e os ultimos que voce usou |
| **Quanto voce ve** | Tres niveis: **Simple**, com o feed, as notificacoes, as mensagens e a busca; **Standard**, tambem com lives, notas, carteira e enquetes; **Nostr genius**, com tudo a vista. Uma instalacao nova comeca simples e oferece mais depois de alguns dias de uso, contados so no seu computador. Nenhum nivel esconde nada de vez: o resto fica em **More**, e **Search** encontra cada funcao pelo nome |
| **Sua aparencia** | Claro, escuro, preto ou como o seu computador; seis cores, quatro tamanhos de texto e uma visao compacta. O menu em cima, a esquerda ou a direita, e toda a largura de uma aba. Em uma aba, o que voce abre fica ao lado da lista de onde veio, e **Keep open** o mantem ali, por exemplo uma live ou as suas notas, enquanto voce continua; **Two columns** em **Settings** desliga isso. **Discreet mode** desfoca mensagens e valores ate o mouse passar por cima |
| **Notificacoes** | Procura a cada 5 minutos, e na hora enquanto o Nostru esta aberto, respostas, mencoes, reacoes, zaps e mensagens privadas. Mostra o numero no icone do Nostru e um aviso pop-up; ambos podem ser desligados em **Settings**, **Notifications** |

---

## O que NAO faz

| O que | Por que |
|-------|---------|
| Guardar sua chave privada sem protecao | Cada conta e salva cifrada com sua propria senha (NIP-49). A chave desbloqueada fica apenas em `chrome.storage.session` (apagada ao bloquear o Nostru ou fechar o navegador) |
| Enviar sua chave de varredura a qualquer servidor | A chave privada de varredura e derivada em memoria na extensao e passada apenas ao processo nativo local via Chrome Native Messaging - nunca pela rede |
| Criar um endereco de pagamento a partir do seu npub | Versoes antigas mostravam um para cada conta, sem perguntar ao dono. Agora um perfil mostra apenas o endereco que o dono publicou |
| Transmitir transacoes automaticamente | A transmissao e sempre uma acao explicita do usuario com um botao dedicado |
| Coletar telemetria | Zero analiticas, zero beacons, zero scripts de terceiros |
| Usar varredura na nuvem | A varredura roda localmente via `host.py` usando um servidor de indice configurado pelo usuario apenas para dados de bloco (tweaks), nunca para chaves privadas |
| Expor historico de transacoes | As saidas Silent Payment sao desvinculaveis on-chain; sem reutilizacao de xpub ou enderecos |

---

## Silent Payments: desligados por padrao, com chave propria

Um endereco Silent Payment (`sp1...`, BIP-352) e um unico endereco que voce pode dar a todos. Cada pagamento chega a um endereco diferente na blockchain, entao ninguem consegue somar o que voce recebeu.

| No Nostru | O que significa |
|-----------|-----------------|
| **Desligados ate voce ligar** | Abra **Wallet**, depois **Silent Payments**, e clique em **Turn on Silent Payments**. Ate la o Nostru nao cria nenhum endereco de pagamento para voce. |
| **Uma chave so para pagamentos** | A chave de pagamento e aleatoria e nao tem relacao com sua chave Nostr. Ninguem consegue calcular esse endereco a partir do seu npub, e seu nsec sozinho nao consegue gastar o dinheiro. |
| **Voce mesmo a guarda** | A chave de pagamento comeca com `nostrupay1`. **Seu nsec e sua senha nao a recuperam.** O Nostru mostra o endereco somente depois que voce clica em **I saved it, show my address**. |
| **Voce decide quem ve** | O endereco nao esta no seu perfil ate voce clicar em **Put on my profile**. O Nostru entao o publica como evento kind 30352 ([NIP-352](docs/nip-352.md)), e qualquer pessoa que abra seu perfil pode pagar voce. |
| **Voce pode troca-la** | **New address** cria um endereco novo com sua propria chave de pagamento; **Use a saved payment key** muda para o endereco de uma chave que voce cola. As chaves anteriores sao mantidas, entao voce continua encontrando os pagamentos para os enderecos antigos. |
| **A chave pode ficar fora** | **Use another wallet** usa a chave de busca (`spscan1...`, BIP-392) de outra carteira Silent Payments, por exemplo em um celular sem internet. O Nostru encontra os pagamentos e nao pode gasta-los: so aquela carteira pode. Tambem funciona quando sua chave Nostr esta em um app de assinatura. Com apenas um endereco (`sp1...`), o Nostru o mostra aos outros e os pagamentos sao procurados naquela carteira. |
| **Voce pode parar** | **Remove from profile** tira o endereco do perfil e **Turn off** desliga a funcao. Relays e pessoas podem guardar uma copia do endereco, entao ainda pode chegar dinheiro la. O Nostru mantem as chaves. |

Como o endereco e feito a partir da chave de pagamento `d`, com `P = d * G` (Y par, conforme BIP-340):

    ScanPub  = P + tagged_hash("nostr-sp/scan",  P_compressed) * G
    SpendPub = P + tagged_hash("nostr-sp/spend", P_compressed) * G
    endereco = bech32m([0x00] + ScanPub_33 + SpendPub_33)      # sp1...

O evento publicado tambem traz `P` (`payment_pubkey`). Com ele, quem tiver a chave privada de varredura consegue calcular a chave de pagamento, entao a chave de varredura e tao sensivel quanto a propria chave de pagamento.

### O endereco antigo, feito do seu npub

As primeiras versoes do Nostru aplicavam a mesma formula a propria chave Nostr (Nostr Silent Payments, NSP). Qualquer pessoa podia calcular esse endereco a partir do seu npub, sem perguntar, e voce nao podia impedir sem trocar de npub. O Nostru nao o mostra nem o publica mais, mas duas coisas continuam verdadeiras:

- **O endereco ainda pode ser calculado.** Outros aplicativos podem mostra-lo e alguem pode te-lo salvo. O dinheiro enviado para la pertence a quem tem o nsec.
- **Voce pode encontrar e mover esse dinheiro.** Em **Wallet**, **Silent Payments**, escolha **Old: from your npub** em **Look for payments to**. Os enderecos feitos com "Det." em versoes antigas estao na mesma lista. Se Silent Payments estiver desligado, clique antes em **Look for payments to an older address**.

Se um endereco antigo ainda estiver no seu perfil, a mesma tela o mostra, com **Remove from profile**.

---

## Vantagens e desvantagens

**O que voce ganha**

| | Por que importa |
|---|----------------|
| Seu consentimento | Ninguem recebe um endereco de pagamento seu se voce mesmo nao o criar e entregar. |
| Chaves separadas | Um nsec roubado nao abre sozinho seus pagamentos, e voce pode trocar a chave de pagamento sem perder seu npub e seus seguidores. |
| Sem ligacao on-chain | Varios pagamentos ao mesmo endereco produzem outputs P2TR sem relacao. A analise em cadeia nao pode agrupa-los. |
| Sem custodiante, sem canal | Ao contrario do Lightning, sem necessidade de liquidez de canal ou no online. |

**O que voce perde**

| | Por que importa |
|---|----------------|
| Mais uma chave para guardar | Se voce perder a chave de pagamento e os dados do navegador, o dinheiro desse endereco esta perdido. |
| Alcance | So pode pagar quem recebe o endereco de voce ou o encontra publicado. |
| Dinheiro indesejado | Com o endereco publico, qualquer pessoa pode enviar dinheiro, tambem de origem ilegal, e voce nao pode recusar. Tim Bouma chamou isso de **culpabilidade do receptor** (receiver culpability). |
| Negabilidade do remetente | Se o endereco ficar ligado ao seu nome real, agora ou mais tarde, quem pagou tambem fica ligado a voce. Tim Bouma chamou isso de **armadilha do doador** (donor entrapment). |
| Sensibilidade da chave de varredura | Quem conseguir a chave de varredura ve todos os pagamentos para esse endereco e as vezes consegue calcular a chave de pagamento. |
| Software local | O Nostru precisa de um processo Python local (`host.py`) para a varredura. So no navegador nao e possivel sem enviar a chave de varredura a um servidor. |
| Dependencia do servidor de indice | A varredura requer dados de tweak por bloco de um servidor de indice. O servidor padrao ve seu IP e o intervalo de varredura. Um servidor proprio evita isso. |
| Bloco inicial | Se voce nao sabe quando deu o endereco pela primeira vez, a varredura precisa comecar antes e demora mais. |

---

## Por que uma extensao e nao um site

A varredura de Silent Payment requer uma chave privada de varredura tao sensivel quanto a propria chave de pagamento. Um site - mesmo servido via HTTPS ou de localhost - nao pode lidar com isso com seguranca. Uma extensao de navegador pode.

| Capacidade | Extensao | Site |
|------------|----------|------|
| Armazenamento de chaves em memoria inacessivel a scripts de pagina | `chrome.storage.session` | Sem equivalente; variaveis JS sao alcancaveis por qualquer script injetado |
| Comunicacao com um processo nativo local | `chrome.runtime.connectNative()` | Nao disponivel - esta API e exclusiva de extensoes |
| Injetar um signatario NIP-07 em cada pagina | Content scripts com acesso ao mundo `MAIN` | Exigiria uma extensao de navegador de qualquer forma |
| Executar tarefas em segundo plano sem aba visivel | Service worker + `chrome.alarms` | Requer servidor ou aba sempre aberta |
| Painel lateral ao lado de qualquer pagina | `chrome.sidePanel` | Impossivel sem extensao |
| Permissoes para usar a chave, por site, conta e acao | Store proprio de permissoes na extensao | Sem equivalente padrao |

**O bloqueio critico para um site que faz varredura de Silent Payments e o Native Messaging.** `chrome.runtime.connectNative()` so pode ser chamado de service workers de extensao e paginas de extensao - nao de nenhuma origem web, nem mesmo `localhost`. Nao ha solucao alternativa.

Sem Native Messaging, um site que faz varredura de Silent Payments tem exatamente duas opcoes:

1. **Enviar a chave de varredura a um servidor.** A chave privada de varredura e `chave de pagamento + tagged_hash(...)` - quem a detiver pode monitorar cada saida Silent Payment enderecoada a voce, para sempre. Dar a um servidor converte um protocolo de pagamento que preserva a privacidade em uma ferramenta de vigilancia.

2. **Varrer na aba do navegador com JavaScript.** A varredura BIP-352 requer multiplicacao escalar secp256k1 para cada transacao em cada bloco desde a altura de nascimento. No volume tipico de rede (milhares de transacoes por bloco, centenas de blocos para varrer), isso levaria horas em uma aba do navegador - e pararia no momento em que a aba fosse fechada.

O modelo de extensao resolve ambos os problemas de forma limpa:

- O service worker em segundo plano deriva `scan_priv` em memoria a partir da chave de pagamento, que so consegue ler enquanto a conta esta desbloqueada.
- Passa a chave diretamente ao processo local `host.py` via um pipe Unix (Chrome Native Messaging). O pipe e privado para o par de processos do SO.
- `host.py` realiza a computacao ECDH localmente, consulta apenas os dados de tweak por bloco (nao a chave) do servidor de indice e retorna apenas os UTXOs que pertencem a voce.
- A chave de varredura nunca e escrita em lugar nenhum. Se o navegador fechar no meio da varredura, ela desaparece. A excecao e a chave que voce cola de outra carteira: ela e salva cifrada.

Isso so e possivel porque a extensao tem `chrome.runtime.connectNative()`. Um site, um PWA e um app web local servido de `file://` ou `localhost` nao tem essa capacidade.

---

## Por que o Nostru e uma estreia absoluta

**Nenhuma extensao de navegador jamais combinou uma identidade social Nostr com Bitcoin Silent Payments.**

O que o torna diferente:

1. **Uma identidade, duas chaves.** Sua chave Nostr diz quem voce e. Uma chave de pagamento separada recebe o dinheiro. A unica ligacao entre elas e o endereco que voce escolhe publicar, assinado com sua chave Nostr, e voce pode troca-lo ou tira-lo do perfil.

2. **Qualquer pessoa pode pagar voce em privado, se voce quiser.** Com o endereco no perfil, qualquer carteira compativel com BIP-352 pode pagar voce, e nada na blockchain liga dois pagamentos seus.

3. **A chave de varredura nunca sai do seu dispositivo.** O service worker em segundo plano a deriva em memoria a partir da chave de pagamento e a passa diretamente a um processo Python local (`host.py`) por um pipe Unix (Chrome Native Messaging). A chave de varredura nunca e gravada em disco, nunca e registrada em log, nunca e enviada pela rede.

4. **Nao e necessario um no blockchain.** A varredura usa um servidor de indice leve (configuravel pelo usuario) que fornece tweaks pre-computados por transacao. O host local verifica a correspondencia criptografica e relata apenas os UTXOs que pertencem a voce.

5. **Sweep completo sem assinatura de terceiros.** O host local constroi e assina a transacao de sweep BIP-341 P2TR completamente em Python usando zero dependencias externas. A extensao recebe a transacao bruta e permite que voce a transmita ou copie para envio manual.

A combinacao - descoberta social via Nostr + pagamentos recebidos silenciosos + assinatura apenas local - nunca existiu em uma unica extensao de navegador.

---

## Creditos

A ideia de mapear identidades Nostr para enderecos Bitcoin Silent Payment foi articulada por **Tim Bouma** (GitHub: trbouma, Nostr: @trbouma). Sua nota sobre culpabilidade do receptor e armadilha do doador no NSP (https://gist.github.com/trbouma/77648ebe1005b181b67d1c4b42c7f31d) e o fundamento intelectual deste projeto: identificou tanto o poder do mapeamento (todo npub ja e um receptor Bitcoin) quanto sua tensao nao resolvida (consentimento, culpabilidade, armadilha). O Nostru comecou como uma implementacao dessa ideia. Sua resposta a questao do consentimento e uma chave de pagamento separada, desligada ate voce ligar; sua resposta a exposicao da chave de varredura e um programa local que faz a varredura.

---

## Padroes propostos

- [NIP-352](docs/nip-352.md) — *Bitcoin Silent Payment Address* — um evento Nostr enderecavel (kind:30352) que publica um endereco BIP-352 Silent Payment sob sua identidade Nostr, sem vincular criptograficamente o endereco a chave Nostr. Voce pode trocar o endereco ou retira-lo. E o unico endereco de pagamento que o Nostru mostra em um perfil. A outra abordagem e NSP (PR [#2355](https://github.com/nostr-protocol/nips/pull/2355)), que calcula um endereco a partir de qualquer npub; o Nostru a usou nas primeiras versoes e agora apenas procura o dinheiro enviado para esses enderecos.

---

## Arquitetura

```
Navegador (Chrome MV3)
  sidepanel.html          <- Interface React
      WalletScreen        <- NWC + Silent Payments
      ProfileView         <- mostra o endereco sp1 publicado no perfil
  background.ts           <- service worker
      Bridge NIP-07       <- assina para aplicativos web, pergunta por site, conta, acao
      Sondagem notificacoes <- DMs, zaps, mencoes
      Handler SP          <- deriva chaves em memoria, chama o host nativo
         |
         | Chrome Native Messaging (stdin/stdout, prefixo comprimento LE 4 bytes)
         v
  host.py (processo local, sem acesso de rede a chaves)
      identify            <- verificacao de versao e capacidades
      scan                <- varredura ECDH BIP-352 sobre tweaks do servidor de indice
      sweep               <- construcao de tx BIP-341 P2TR + assinatura Schnorr
```

---

## Silent Payments - Como usar

### Passo 1 - Instalar o host nativo

A logica de varredura e assinatura roda como script Python local. Nao tem dependencias externas (stdlib Python 3.9+ puro).

```bash
git clone https://github.com/i2dor/nostru
cd nostru/tools/nostru-sp
python3 install.py --extension-id=<SEU_ID_DE_EXTENSAO>
```

Se voce instalou o programa auxiliar com o Nostru 0.1.0 ou anterior, baixe o codigo novo (`git pull`) e execute de novo o ultimo comando: as versoes anteriores nao conseguiam pesquisar com o servidor padrao e a rede recusava as suas transacoes de sweep.

Encontre seu ID de extensao em `chrome://extensions` (ative o modo desenvolvedor). A tela Wallet tambem o mostra, com o comando completo, quando Silent Payments esta ligado.

Para verificar a instalacao:

```bash
python3 install.py --verify
```

Para desinstalar:

```bash
python3 install.py --uninstall
```

### Passo 2 - Ligar Silent Payments

Desbloqueie o Nostru, abra **Wallet** e depois **Silent Payments**.

1. Clique em **Turn on Silent Payments**. Se voce ja guardou uma chave de pagamento, clique em **I already have a payment key** e cole-a.
2. Na caixa **Save your payment key first**, clique em **Show** ou **Copy payment key** e guarde a chave onde voce guarda seu nsec.
3. Clique em **I saved it, show my address**.

Para ver a chave de novo mais tarde, clique em **Payment key**. Se voce ja usou outras chaves, o botao se chama **Payment keys** e mostra todas.

### Passo 3 - Varrer por pagamentos

Em **Wallet**, **Silent Payments**, escolha o endereco em **Look for payments to**. **Birthday height** e o bloco onde a busca comeca: deixe vazio para um endereco criado aqui pelo Nostru, que sabe o dia e comeca um dia antes. Para qualquer outro endereco, preencha (**Find it for me** estima pela sua publicacao mais antiga). Deixe **Tip height (opt)** vazio para buscar ate o bloco mais novo; o Nostru pergunta o numero dele ao endpoint Esplora. Depois escolha um metodo:

| Metodo | Campo | Botao |
|---------|-------|-------|
| **Indice SP** (padrao) | SP index server | **Scan for payments** |
| **Esplora** | Esplora endpoint (max. 20 blocos) | **Scan via Esplora** |
| **Uma transacao** | txid | **Check tx** |

Um pagamento novo aparece depois da primeira confirmacao. Para ver antes, use **Check tx** com o ID da transacao.

Em todos, o host local realiza ECDH com sua chave de varredura. Nenhuma informacao de chave privada sai do seu dispositivo. Veja [Backends de varredura](#backends-de-varredura) para detalhes.

### Passo 4 - Sweep

Uma vez encontrados os UTXOs, insira um endereco Bitcoin de destino e uma taxa de comissao (sat/vB), depois clique em **Build sweep transaction**. O host local:

1. Deriva o escalar de gasto por saida (`b_spend + t_k mod n`)
2. Calcula o sighash BIP-341 para cada entrada
3. Assina com BIP-340 Schnorr usando um valor aux aleatorio
4. Retorna a transacao serializada bruta

Voce entao pode:
- **Copy raw TX** - colar em qualquer ferramenta de transmissao Bitcoin
- **Broadcast** - envia diretamente para mempool.space/api/tx

---

## Compartilhando seu endereco

Envie seu endereco `sp1...` a quem deve pagar voce, ou clique em **Put on my profile** para que qualquer pessoa que abra seu perfil o encontre. Outros perfis mostram um endereco Silent Payment apenas se o dono publicou um.

Os remetentes usam qualquer carteira compativel com BIP-352; nao precisam saber nada sobre Nostr.

---

## Testando com uma conta descartavel

A forma mais segura de verificar o fluxo completo (receber, varrer, sweep) sem arriscar fundos reais ou vincular a identidade principal.

### O que voce precisa

- Nostru instalado e o host nativo configurado (ver Passo 1 acima)
- Uma carteira compativel com BIP-352 para enviar (por exemplo Cake Wallet ou Wasabi Wallet)
- Uma pequena quantidade de Bitcoin mainnet (1000-5000 sat; acima do limite de dust)

Testnet nao e recomendado - o indice padrao cobre apenas mainnet.

### Passo a passo

**1. Criar uma conta descartavel**

No Nostru, abra o menu de contas, clique em **Add account** e crie uma conta nova. NAO publique nada dela. Anote a altura de bloco atual - este e seu birthday height.

**2. Ligar Silent Payments**

Faca o [Passo 2](#passo-2---ligar-silent-payments) com a conta descartavel e guarde a chave de pagamento dela.

**3. Copiar o endereco**

Clique em **Copy** ao lado do endereco `sp1...`. Nao o coloque no perfil.

**4. Enviar para o endereco SP**

De uma carteira compativel com BIP-352, envie para o endereco `sp1...`. Anote:
- O ID da transacao (txid)
- A altura de bloco em que foi confirmada

**5. Varrer**

Na tela Wallet, defina **Birthday height** como a altura de bloco do passo 1 e **Tip height (opt)** como o bloco atual. Clique em **Scan for payments** (usa o indice SP padrao). Se o indice nao estiver disponivel, use **Check tx** com o txid ou **Scan via Esplora** — veja [Backends de varredura](#backends-de-varredura).

**6. Sweep**

Insira um endereco da sua propria carteira que comece com `bc1` e uma taxa de comissao, depois clique em **Build sweep transaction**. Copie ou transmita a transacao.

### O que uma teste bem-sucedida prova

| Verificacao | O que valida |
|------------|-------------|
| O Nostru mostra o endereco sp1 | A chave de pagamento foi criada, guardada e transformada em endereco |
| Remetente usa carteira BIP-352 padrao | Enderecos sp1 do Nostru sao compativeis com o ecossistema |
| Varredura encontra o UTXO | ECDH do host nativo, consulta ao servidor de indice e derivacao de chaves funcionam de ponta a ponta |
| Sweep e confirmado | Assinatura BIP-341 P2TR e Schnorr estao corretas |

Guarde a chave de pagamento da conta descartavel ate ter movido o dinheiro.

---

## Backends de varredura

Dois metodos encontram Silent Payments recebidos em um intervalo de blocos, e **Check tx** verifica uma unica transacao, lida do mempool.space. Em todos, a chave privada de varredura permanece no seu dispositivo.

| Backend | Protocolo | Ideal para |
|---------|-----------|-----------|
| **Indice SP** | REST HTTP | Padrao; rapido; requer servidor de indice BIP-352 |
| **Esplora** | REST HTTP | Sem indice dedicado; baixa blocos brutos localmente; max. 20 blocos por varredura |

### Indice SP

Padrao: `https://silentpayments.dev/blindbit/mainnet`. Serve qualquer servidor com a API v1 do BlindBit oracle, por exemplo `https://bitview.space/blindbit/mainnet` ou [um proprio](https://github.com/setavenger/blindbit-oracle). Para cada bloco o servidor retorna os tweaks precomputados `input_hash × A_sum` e um filtro das saidas novas (BIP-158); o host local faz o ECDH e pede as saidas de um bloco apenas quando o filtro indica que pode haver um pagamento. Nao aparecem pagamentos abaixo de 600 sat. O dinheiro que ja foi movido so aparece se voce marcar **Also show payments that you already moved**, e entao demora mais: um bloco que pode ter um pagamento e lido inteiro do explorador de blocos (por padrao `https://mempool.space`).

**Privacidade:** o servidor de indice ve seu IP, o intervalo de varredura (nascimento ate ponta) e os blocos cujas saidas voce pede, o que indica que ali pode haver um pagamento para voce. Nao ve sua chave de varredura nem qual saida e sua.

### Esplora

Baixa transacoes brutas de uma API Esplora publica ou auto-hospedada (`https://mempool.space` por padrao) e calcula tweaks localmente. Nao requer indice SP dedicado. Limitado a 20 blocos por varredura.

---

## Configuracao de relays

Os relays padrao estao listados em `src/core/ndk/config.ts`. Cada conta tem os seus proprios relays. Voce pode adiciona-los ou remove-los nas Configuracoes, ou usar a lista que a conta ja tem no Nostr (NIP-65). As alteracoes entram em vigor imediatamente.

---

## Permissoes

| Permissao | Por que |
|-----------|---------|
| `storage` | Salvar contas, relays, bloqueios, silencios, URI NWC |
| `sidePanel` | Abrir no painel lateral do navegador |
| `nativeMessaging` | Conectar ao host local `nostru.sp` para varredura/sweep Silent Payment |
| `notifications` | Notificacoes do sistema para mencoes, zaps e DMs |
| `alarms` | Sondagem em segundo plano a cada 5 minutos |
| `scripting` | Colocar o codigo de login nas paginas, apenas enquanto **Sign in to websites with Nostru** esta ligado. Ler a descricao de uma foto ou o momento de um video que voce escolhe com **Post on Nostr with Nostru**. Procurar a conta Nostr da pagina cujos comentarios voce abre |
| `contextMenus` | A entrada **Post on Nostr with Nostru** no menu do botao direito. Nao da acesso as paginas |
| `idle` | Bloquear o Nostru quando ninguem usa o computador |
| `activeTab` | Ler a descricao da foto em que voce clica com o botao direito, so nessa pagina e so depois do clique |
| `https://*/*`, `http://*/*` (opcional) | **Nao existe quando voce instala o Nostru.** O Chrome pergunta quando voce liga **Sign in to websites with Nostru** ou **Comments on web pages**, e o acesso e devolvido quando os dois estao desligados. So para o GitHub quando voce aperta **Update**, e para um unico servidor que sem ele nao responde a um zap ou nao entrega uma foto |

---

## Compilar a partir do codigo-fonte

```bash
npm ci
npm run build        # build de producao -> dist/chrome-mv3/
npm run dev          # modo dev com HMR
npm test             # testes unitarios vitest
```

Carregue `dist/chrome-mv3/` como extensao desempacotada no Chrome.

**Primeiros passos.** Depois da instalacao, o Nostru abre uma unica vez uma pagina de boas-vindas: fixe o icone, clique nele e crie uma conta ou importe sua chave. A uma conta nova sao sugeridas pessoas para seguir: o autor do Nostru, uma conta que essa pessoa recomenda e contas escolhidas ao acaso entre as que varias pessoas conhecidas seguem. Ninguem e escolhido por voce. Para abrir o Nostru em uma aba em vez do painel lateral, use **Settings**, **Appearance**, **Open Nostru in**.

---

## Notas de seguranca

- **O nsec nunca passa pela rede.** Cada conta e salva cifrada com sua propria senha (NIP-49, `ncryptsec`). A chave desbloqueada fica em `chrome.storage.session` (apenas memoria, apagada ao bloquear o Nostru ou fechar o navegador).
- **Os sites ficam de fora ate voce deixar.** Nenhuma pagina contem codigo do Nostru ate voce ligar **Settings**, **Web pages**, **Connected sites**, **Sign in to websites with Nostru**. Depois disso, cada site ainda pergunta.
- **O Nostru se bloqueia sozinho** apos 15 minutos sem uso e quando a tela do computador e bloqueada. Mude o tempo em **Settings**, **Account and keys**, **Lock Nostru after**. Uma busca de pagamentos em andamento pode terminar antes.
- **O link da carteira e salvo cifrado** com uma chave feita a partir do seu nsec, entao so abre enquanto a conta esta desbloqueada.
- **A chave de pagamento e salva cifrada** (AES-GCM, com uma chave feita a partir do seu nsec), entao so abre enquanto a conta esta desbloqueada. Em outro computador o nsec nao a recupera: voce precisa do texto `nostrupay1...` que guardou.
- **scan_priv e spend_priv sao derivados sob demanda** e passados apenas ao host nativo via stdin. Nunca sao gravados em disco, nunca registrados em log, nunca incluidos em nenhuma requisicao de rede.
- **O host nativo e sandboxed.** O Chrome Native Messaging limita o host a se comunicar apenas com extensoes que listam seu nome em `allowed_origins`. O caminho do binario do host e o ID de extensao permitido sao definidos no momento da instalacao.
- **O arquivo de configuracoes nao contem segredos.** **Export settings** salva suas opcoes, relays e listas de bloqueados, silenciados, salvos e fixados. Chaves, senhas, o link da carteira e as permissoes dos sites nunca estao nele.
- **Nao ha segredos neste repositorio.** Os documentos de configuracao usam marcadores de posicao; os testes usam chaves de teste geradas.
- **A desvinculabilidade de saidas BIP-352** significa que, mesmo que o servidor de indice seja comprometido, ele aprende apenas que alguem varreu um intervalo de blocos - nao quais saidas pertencem a voce, pois a etapa ECDH ocorre localmente.

---

## Como nao se doxxar

Silent Payments quebram a analise em cadeia: dois pagamentos ao mesmo endereco produzem saidas sem relacao na blockchain. Mas um endereco no seu perfil e publico. Quem o encontra ali sabe que esta pagando *voce* e pode guarda-lo por quanto tempo quiser.

Estes sao os riscos praticos e o que fazer em cada caso:

| Risco | O que vaza | Medida |
|-------|-----------|--------|
| **Endereco no perfil** | Aparece ao lado do seu nome, da sua foto e do seu dominio NIP-05. | Clique em **Put on my profile** apenas se quiser isso. Caso contrario, envie o endereco diretamente a quem paga voce. |
| **Endereco antigo, do npub** | Qualquer pessoa ainda pode calcula-lo, entao o dinheiro enviado para la fica ligado ao seu npub. | De as pessoas apenas o endereco novo. |
| **Exposicao de IP nos relays** | Cada relay registra o seu IP junto ao seu npub. Varios operadores podem correlacionar voce entre sessoes. | Roteie o trafego de relay pelo Tor ou uma VPN. |
| **Servidor de indice SP** | O servidor de indice (padrao: silentpayments.dev) ve o seu IP, o seu intervalo de varredura (bloco inicial ate a ponta) e em quais blocos pode haver um pagamento para voce. Nao ve a sua chave privada nem quais UTXOs sao seus. | Hospede o seu proprio indice ou roteie as requisicoes pelo Tor. Defina uma URL de servidor personalizada na tela de Wallet. |
| **Transmissao e consulta de transacoes** | **Broadcast**, **Check tx**, **Find it for me** e um **Birthday height** vazio consultam o mempool.space, que ve seu IP e a transacao ou o bloco consultado. | Use o seu proprio no Bitcoin ou copie a TX bruta e envie pelo Tor com uma ferramenta separada. |
| **Pesquisa** | Os relays de pesquisa e, para nomes, o servidor de pesquisa do Primal veem seu IP e as palavras pesquisadas, tambem o comeco de um nome enquanto voce digita. | Use Tor ou uma VPN, ou nao pesquise coisas privadas. |
| **NWC URI** | Sua URI `nostrwalletconnect://` e uma credencial de portador. Quem a obtiver pode esvaziar a sua carteira ate o limite de gasto configurado. | Nunca a publique, tire screenshot ou cole em um documento compartilhado. Trate-a com o mesmo cuidado que o seu nsec. |
| **Metadados kind:0 sao permanentes** | Nome, imagem, NIP-05 e bio sao publicados nos relays e ficam permanentemente vinculados ao seu npub - e ao endereco, se voce colocar um no perfil. | Revise o seu perfil antes de colocar o endereco nele. |

**Separacao de identidades**

A chave de pagamento ja e separada da sua chave Nostr. Para maior privacidade:

1. Nao coloque o endereco no seu perfil; envie-o apenas a quem paga voce.
2. Para outro grupo de pessoas, crie uma segunda conta que voce nunca use para notas sociais e ligue Silent Payments nela. Ela tera sua propria chave de pagamento.
3. Nao mova o dinheiro das duas para o mesmo endereco Bitcoin, porque isso as liga.

**O que voce nao pode desfazer**

Relays e pessoas podem guardar um endereco depois que voce o tira do perfil, e o endereco antigo sempre pode ser calculado a partir do seu npub. O dinheiro enviado para qualquer um dos dois continua chegando a voce, entao guarde todas as chaves de pagamento que ja usou.

---

## Contato

Nostr: [npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7](https://njump.me/npub17ph4attxued865ehp9j6dtfhpzj9az55wvur8dzq6t4y633qveuqvn9wf7)
