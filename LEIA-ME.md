# Li Bakes, site

Site estático, sem servidor e sem base de dados. Feito para viver no GitHub Pages.

## Ficheiros

| Ficheiro | O que é | Mexe-se? |
|---|---|---|
| `index.html` | estrutura da página | raramente |
| `estilo.css` | todo o aspecto visual | raramente |
| `loja.js` | funcionamento da loja | raramente |
| `produtos.json` | **produtos, preços, textos, definições** | é este que muda |
| `gestao.html`, `gestao.webmanifest` | entrada da gestão, para pôr no ecrã principal do telemóvel da loja | nunca |
| `logo.png`, `partilha.jpg` | logótipo e imagem de partilha | quando a marca mudar |
| `letra-*.woff2` | os tipos de letra | nunca |
| `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png`, `icone-*.png`, `site.webmanifest` | ícones do separador e do telemóvel | quando a marca mudar |
| `fotos/` | fotografias dos produtos e da galeria (criada ao publicar) | sempre que houver fotos novas |

Todos os ficheiros vão para a raiz do repositório, lado a lado.

## Pôr no ar

1. Criar um repositório no GitHub e enviar estes ficheiros.
2. Em **Settings › Pages**, escolher a branch `main` e a pasta `/ (root)`.
3. O endereço fica `https://<utilizador>.github.io/<repositório>/`.
4. O endereço do site está escrito no `index.html`, em `canonical`, `og:url` e `og:image`. O WhatsApp só mostra a imagem com o endereço completo. Se o endereço mudar, mudam-se os três.

## Alterar produtos, preços e textos

Não é preciso mexer em código.

1. Abrir a gestão em `libakes.github.io/#gestao`. Os clientes não veem a ligação. Depois da primeira vez, aparece no rodapé desse equipamento.
2. Alterar o que for preciso. Fica guardado só nesse equipamento.
3. Carregar em **Publicar**, no topo da gestão. Um a três minutos depois os clientes veem as alterações, e a gestão avisa.

### Ligar o botão Publicar, uma só vez em cada equipamento

As instruções estão em **Gestão › Definições › Publicar**. Cria-se uma chave no GitHub, com a conta da loja, e cola-se ali.

- A chave serve só para os dois repositórios da loja, o do site e o das encomendas, e fica só nesse navegador. Não vai para o site, nem para o pacote. Não a enviar por
  mensagem, nem a usar em equipamentos partilhados, e proteger a gestão com um código.
- Dura um ano. A gestão avisa três semanas antes de acabar.
- Se um equipamento se perder, apagar a chave dele em https://github.com/settings/personal-access-tokens.
- Se algo correr mal a meio, o site fica como estava. O GitHub guarda todas as versões anteriores.
- O botão só publica o que se muda na gestão. O `index.html`, o `estilo.css` e o `loja.js` enviam-se à mão.

## Encomendas: cópia automática

As encomendas vivem no navegador, que as pode apagar. No Safari do iPhone e do iPad isso acontece ao fim de sete dias de uso sem
visitar o site. Por isso há três proteções:

1. **Cópia automática.** Cada encomenda registada, alterada ou apagada segue para `encomendas.json`, num repositório **privado** da
   loja (`li-bakes-encomendas`). Num equipamento novo, basta ligar o GitHub e as encomendas voltam. A gestão recusa repositórios públicos.
2. **Ecrã principal.** Abrir `libakes.github.io/gestao.html` no telemóvel da loja e juntá-la ao ecrã principal. O ícone tem uma
   memória só dele, separada do Safari: é nele que se liga o GitHub e se registam as encomendas, colando a mensagem do cliente.
3. **WhatsApp.** A mensagem original do cliente continua na conversa e pode ser registada outra vez.

Ao registar, a gestão compara os preços, a data e as quantidades com os da loja, e pergunta antes de aceitar o que não bate certo.

## Limites e sinal

- **Máximo por encomenda:** 10 de cada produto, em **Definições**. Cada produto pode ter o seu, em **Produtos**.
- **Máximo por fornada:** em **Produtos**. Conta com as encomendas registadas. Quando se esgota, o site deixa de aceitar esse produto
  nesse dia. Com o GitHub ligado, a contagem publica-se sozinha, só com números, sem nomes.
- **Sinal:** 30%, em **Definições**. Aparece no resumo, na mensagem, no talão e nas respostas da gestão. Com 0 desaparece.

### Publicar à mão

Continua a ser possível, em **Definições › Publicar › Publicar à mão**: descarregar o pacote, descompactar e enviar para o GitHub o
`produtos.json` e a pasta `fotos/` que vêm lá dentro. Quando o site ficar igual ao que está no equipamento, o aviso desaparece
sozinho. O botão **Já publiquei** faz essa confirmação na hora.

Enquanto houver alterações por publicar, aparece uma faixa cor de tijolo no topo do site, só nesse equipamento.
Se alguém mudar o `produtos.json` no GitHub entretanto, a gestão avisa antes de se perder alguma coisa.

**Atenção aos nomes.** Se descarregar um ficheiro duas vezes, o computador chama-lhe `index (1).html` e o site
deixa de o encontrar. Os nomes têm de ser exatamente os da tabela.

O pacote guarda as fotografias como ficheiros separados em vez de as meter dentro do
`produtos.json`. Faz diferença: com as fotografias lá dentro, cada visita descarregava
o ficheiro inteiro antes de ver o que quer que fosse.

## Sabores e tamanhos

Um produto pode ter escolhas, cada uma com o seu preço. Em **Gestão › Produtos** diz-se se são **Sabores** (cookies),
**Tamanhos** ou **Opções** (brownie, que junta sabor e tamanho), e o botão e os textos do site acompanham. Uma opção sem preço usa o do produto.

Uma opção com **Caixa sortida: 6 peças** deixa o cliente compor a caixa com os outros sabores. A Semana conta as cookies em
unidades, juntando caixas simples e sortidas.

## Bolo de aniversário (pedido próprio)

Um produto com **Pedido próprio** ligado, em **Gestão › Produtos**, não tem quantidades: o cliente escolhe tamanho, massa e recheio, diz
o que quer escrito e envia um pedido à parte. Os tamanhos escrevem-se um por linha, com o preço (`10 pessoas = 50`), as massas e os
recheios separados por vírgulas.

Depois de registar o pedido, carregar em **Acertar preço**, em **Encomendas**. Só então aparece **Pedir sinal**, já com o valor certo.

## Galeria

Em **Gestão › Galeria**, o botão **Juntar fotografias** aceita várias de uma vez e não pede produto nenhum. As setas mudam
a ordem, a legenda é opcional e só aparece quando o cliente abre a fotografia. As fotografias dos produtos também entram,
depois das soltas, e podem desligar-se no mesmo sítio.

Até serem publicadas, as fotografias ocupam espaço no navegador, que leva entre quinze e vinte de cada vez. Para juntar mais, publicar
primeiro essas e continuar depois. As que já estão no site não contam para esse limite.

## Antes de abrir ao público

- [ ] Pôr o número de WhatsApp verdadeiro em **Definições › Contactos** (por exemplo 912 345 678).
- [ ] Confirmar os alergénios de cada produto e marcar **alergénios confirmados** em **Produtos**. Os que lá estão foram
      deduzidos do nome. Até serem confirmados, o site diz ao cliente que a lista está por confirmar e as etiquetas saem
      com o espaço em branco. É informação obrigatória na venda à distância, antes da compra.
- [ ] Pôr o endereço da página de Instagram. Vazio, o ícone não aparece.
- [ ] Preencher o local de levantamento e as formas de pagamento.
- [ ] Definir um código de acesso à gestão, se o site for público.
- [ ] Tirar fotografias aos produtos. É o que mais peso tem na decisão de comprar.

## Recolha

Por agora a loja só faz levantamento, e o site nem pergunta: não mostra opções nem pede morada.
Para passar a fazer entregas ao domicílio, ligar **entrega ao domicílio** em
**Definições › Recolha e pagamento**. Com as duas ligadas, o cliente escolhe, e os campos
de taxa e de entrega grátis passam a contar.

## Quando a loja estiver registada

O livro de reclamações eletrónico é obrigatório para quem vende bens ao público, incluindo
por meios digitais, e a ligação tem de estar visível no site. O campo já existe em
**Definições › Obrigações legais**: vazio não aparece, preenchido aparece no rodapé.

## Coisas a saber

**Registar uma encomenda.** Tocar na ligação do talão que vem na mensagem e carregar em **Registar na gestão**. Da
primeira vez, num equipamento novo, aparece **Sou da loja**. Em alternativa, colar a mensagem inteira em **Encomendas**.
A mesma encomenda não entra duas vezes.

**As encomendas vivem no navegador de quem gere a loja.** Chegam por WhatsApp e são
registadas na gestão, ficando guardadas nesse equipamento. Convém usar sempre o mesmo
e, de vez em quando, usar **Guardar cópia** em Definições. Se quiser uma cópia automática
por email, preencha o campo **Receber cópia das encomendas em** com o endereço de um
formulário (Formspree, Google Apps Script ou semelhante). Vazio, nada é enviado.

**O código de acesso à gestão afasta curiosos, não é segurança a sério.** Num site
estático todo o código está à vista. Não guarde nada sensível.

**Abrir o `index.html` com dois cliques não funciona bem.** Os navegadores bloqueiam a
leitura de ficheiros locais e a montra aparece vazia. Ver sempre pelo endereço publicado.

## Calendário

A regra está em **Definições › Calendário**: dia de entrega, dia de fecho e hora.
Por omissão, entrega ao domingo e encomendas até quarta-feira às 23h59.

No bloco de datas, cada toque muda o estado:
aberta → **fornada cheia** (continua visível, marcada como esgotada) → **fechada**
(desaparece do site) → aberta outra vez.
