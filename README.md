# VYBE

Site institucional e portfólio em **HTML, CSS e JavaScript**, com arquivos separados e sem dependências de instalação.

## Visualizar

Abra a pasta no VS Code e inicie o **Live Server**, ou use Node.js 18 ou superior:

```sh
npm run dev
```

Acesse `http://127.0.0.1:4173`. Não é necessário executar `npm install`.

O `index.html` também abre diretamente, com navegação nativa do carrossel. A distorção de vidro usa WebGL 2 e funciona ao servir a página por HTTP/HTTPS, inclusive no GitHub Pages.

## Organização

| Arquivo ou pasta | Conteúdo |
| --- | --- |
| `index.html` | Estrutura, textos, projetos e links da página |
| `assets/css/base.css` | Cores, tipografia, navegação e hero |
| `assets/css/effects.css` | Animações existentes e seção Sobre |
| `assets/css/projects.css` | Seção Projetos, carrossel e visualização ampliada |
| `assets/css/preloader.css` | Tela preta, saída do pré-load e entrada do site |
| `assets/js/bootstrap.js` | Inicialização das entradas e alternativa de leitura |
| `assets/js/preloader.js` | Partículas coloridas formando VYBE em branco |
| `assets/js/app.js` | Configurações e inicialização dos efeitos |
| `assets/js/metallic-paint.js` | VYBE com acabamento de metal líquido |
| `assets/js/scroll-effects.js` | Scroll Float e Scroll Reveal |
| `assets/js/carousel-renderer.js` | Distorção de vidro nas bordas do carrossel |
| `assets/js/flex-carousel.js` | Arraste, navegação, contador e modal de projetos |
| `assets/images/projects/` | Imagens do portfólio, prontas para substituir |
| `scripts/` | Servidor local e verificação do projeto |

## Trocar as imagens pelo VS Code

Substitua os quatro arquivos em `assets/images/projects/`, mantendo os nomes, ou altere os caminhos `src` das imagens dentro da seção `id="projetos"` no `index.html`.

Você pode usar JPG, PNG, WebP ou SVG. Ao mudar a extensão, atualize também o `src`. O carrossel mantém a proporção natural de cada imagem, inclusive com formatos diferentes na mesma faixa. Os exemplos usam **1200 × 900 px**.

Cada botão `.project-card` permite editar:

- `data-title`: legenda do projeto no carrossel, oculta durante o zoom.
- `alt` da imagem: descrição acessível da prévia.

Os arquivos atuais são demonstrações visuais, sem indicação de clientes reais. Você também pode adicionar ou remover cartões: o contador e a navegação se adaptam automaticamente.

## Seções e efeitos

A ordem é **Pré-load → Início → Sobre → Projetos → Rodapé**. A seção Projetos usa os mesmos efeitos de rolagem da identidade do site e o layout do Flex Carousel: imagens com proporção natural, lente nas bordas, legenda central e contador discreto.

O carrossel aceita arraste, gesto horizontal e teclado. Clique diretamente em uma imagem para centralizá-la e ampliá-la dentro da própria galeria. As outras imagens se afastam, a lente suaviza e a legenda desaparece. Clique novamente ou pressione Escape para voltar. Não há botão Ver projeto, janela de detalhes ou descrição da imagem.

Na área do carrossel, use Esquerda/Direita para navegar, Home/End para ir ao primeiro/último projeto e Enter para alternar o zoom. A rolagem vertical da página permanece disponível.

O pré-load usa uma tela preta com partículas em azul, pervinca e coral. Elas se reúnem e formam VYBE em branco; depois, uma cortina sobe e revela o site com uma entrada suave. As animações do cabeçalho e da apresentação aguardam essa liberação. O tempo de formação pode ser ajustado em `assets/js/preloader.js`; a saída e a entrada estão em `assets/css/preloader.css`.

O VYBE do cabeçalho anima uma vez por carregamento. A preferência de reduzir movimento é respeitada; há alternativas sem WebGL para o carrossel e para o logo metálico.

Os links Arquivo e Contato estão reservados para seções futuras.

## Verificar

As otimizações de desempenho reutilizam texturas e objetos de desenho, evitam repetir estilos que já estão aplicados e limitam a limpeza dos canvases às áreas necessárias. Os buffers temporários do pré-load e da preparação do logo metálico são liberados após o uso. A estrutura, o CSS, os shaders, as quantidades de partículas, as durações e as resoluções dos efeitos foram preservados.

```sh
npm run check
```

Verifica sintaxe, caminhos locais, separação do HTML/CSS/JS, ordem das seções, proporções naturais, continuidade do carrossel e sincronização do pré-load. Esta checagem não substitui a revisão visual no navegador.

## GitHub Pages

Envie o conteúdo desta pasta para o repositório. Em **Settings → Pages**, selecione a publicação pela branch desejada e a pasta **/ (root)**. O site não exige build e usa caminhos relativos, compatíveis com páginas de repositórios.

Os arquivos de backup locais, metadados de trabalho e ZIPs estão excluídos pelo `.gitignore` e não fazem parte do pacote de publicação.

## Referências

Os shaders metálico e de vidro foram adaptados de componentes do [React Bits](https://reactbits.dev/). Os créditos e as condições de uso estão em [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
