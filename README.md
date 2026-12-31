# Vão 6.2

Editor 3D de ambientes para levantamentos de campo. Permite descrever a geometria e as propriedades térmicas de uma sala ou de vários pavimentos. Funciona no navegador, sem cadastro ou envio dos levantamentos para um servidor.

[Abrir no GitHub Pages](https://erickcampos50.github.io/criador-ambientes/) · [Baixar o aplicativo](https://github.com/erickcampos50/criador-ambientes/raw/refs/heads/main/index.html) · [Ver o arquivo no GitHub](./index.html)

Abra o arquivo `index.html` em um navegador com WebGL 2. Esse arquivo inclui o aplicativo completo, com Three.js incorporado. No celular, abra no navegador em vez da prévia de documentos do gerenciador de arquivos.

## Orientação na tela

No celular em pé, arraste a alça acima do nome do ambiente ou use as setas. Recolha o painel para inspecionar o 3D, mantenha a altura intermediária para ajustar medidas ou expanda para editar listas. Tocar em uma parede no 3D pausa o giro e reabre o painel. A câmera reúne os controles de vista e zoom. Em telas largas, o painel fica ao lado do modelo.

- **Sala** reúne o uso, as dimensões, a vistoria e quatro atalhos. Em **Piso e norte** ficam o nome, o azimute geral e a condição sob o piso. **Ficha** mostra o levantamento do ambiente atual.
- **Paredes** permite mudar de face pelas setas ou pela lista. Use **Inserir** para criar aberturas, **Elementos** para editar o que já existe e **Detalhes** para configurar contato, composição térmica, cópias e proteções.
- **Pavimento** agrupa **Ambientes**, **Andares** e **Resumo**. A lista ganha um filtro quando há mais de quatro ambientes. A opção **Est. nº** considera somente o ambiente selecionado.
- **Revisão** reúne pendências, edição em lote e EnergyPlus. Depois de marcar ambientes, toque em **Editar em lote**. Confira o total fora do filtro atual. **Seleção** volta à lista e mantém as marcações e os ajustes ainda em edição.
- A **lupa** busca ferramentas, nomes de ambientes e zonas em todos os andares. Experimente “brise”, “orientacao” ou “Sala 102”. No teclado, use Ctrl+K ou ⌘K, setas e Enter. Esc fecha a busca.
- O menu **vão ⌄** abre projetos, cria modelos e carrega o exemplo de três pisos. **Salvar** baixa o JSON editável.

## Estimativa rápida

Em **Sala**, escolha o uso, confira largura, profundidade e pé-direito e toque em **Estimar**. O cálculo roda no navegador, inclusive offline. A troca do perfil conserva as medidas e os valores manuais. **Novo projeto** começa outro modelo. Se o projeto anterior tiver um nome ambíguo como “Sala 101”, escolha o perfil adequado. Em um prédio use **Revisão → Marcar visíveis → Editar em lote → Uso e zonas** para fazer isso de uma vez.

1. Confira o cenário **Sem sol** e alterne para **Com sol**. Veja a decomposição em watts. Os dois cenários mostram sensibilidade a hipóteses distintas. Nenhum deles é limite estatístico ou capacidade nominal recomendada.
2. Em **Ajustar exposição, uso e clima**, faça comparações sem alterar o projeto. As sugestões aparecem em cinza. Um número digitado, inclusive zero, substitui apenas aquele parâmetro. Apagar o valor volta a usar a sugestão. A vazão sugerida acompanha a ocupação efetiva.
3. Para guardar alterações, toque em **Salvar ajustes no projeto** e depois em **Salvar** no cabeçalho. Os bulbos seco e úmido valem para o projeto inteiro. Os demais dados do ajuste valem para o ambiente. A radiação do comparativo é temporária. O JSON separa os dados originais em `levels` do resumo derivado em `hipoteses`, recalculado a cada exportação. Os totais de uso da revisão contam somente dados informados.
4. Para simular o conjunto ao longo de um dia, abra **EnergyPlus**. Confira **Valores usados por ambiente** e os avisos antes de exportar. Um asterisco identifica os valores derivados por perfil. O leitor de CSV tenta reconhecer também o modelo anterior do Vão 6.0.

### Critérios dos valores padrão

São cenários de partida para triagem. Densidades dividem a área útil, arredondando a população para cima. Na tabela, P é o número de pessoas e A é a área em m². Os horários alimentam a simulação. A estimativa rápida considera ocupação e potências coincidentes, mesmo no cenário sem sol.

| Perfil | Ocupação | Luz | Equipamentos | Ar externo em m³/h | Uso | W/pessoa |
|---|---:|---:|---:|---:|---:|---:|
| Quarto | 2 | 5 W/m² | 0 W | 0 | 22–08 h | 81 |
| Sala de estar | 3 | 5 W/m² | 120 W | 0 | 14–22 h | 108 |
| Sala de aula universitária | 1 por 1,5 m² | 9 W/m² | 15 W/m² | 3,6 × (3,8 P + 0,3 A) | 08–16 h | 120 |
| Escritório | 1 por 10 m² | 9 W/m² | 15 W/m² | 3,6 × (2,5 P + 0,3 A) | 08–18 h | 120 |
| Biblioteca | 1 por 10 m² | 9 W/m² | 5 W/m² | 3,6 × (2,5 P + 0,6 A) | 08–18 h | 120 |
| Corredor | 0 permanentes | 4 W/m² | 0 W | 0 | 07–22 h | 120 |

A hipótese residencial sem ar externo representa a ausência de uma vazão mecânica atribuída ao aparelho. Não representa uma recomendação de qualidade do ar. Não há infiltração automática. O corredor começa sem climatização. A sala de aula pressupõe ensino superior, com ar exterior tratado na zona. Substitua a lotação pelas carteiras e confira quem trata o ar de renovação. Se outra unidade tratar integralmente esse ar, evite contabilizá-lo duas vezes. Em todos os perfis comuns exaustão e reposição começam em zero.

**Laboratório e Uso especial** exigem pessoas, luz, equipamentos, ar exterior, exaustão e reposição. Informe zero onde não houver contribuição. A janela de uso sugerida é 08–18 h no laboratório e 00–24 h em uso especial, com 120 W/pessoa. Mesmo preenchidos, o resultado rápido é parcial. Ambientes hospitalares, processos, cozinhas, pressurização e exaustão localizada exigem balanço específico. Frestas pendentes, vãos em conflito e lajes não confirmadas também exigem revisão.

### Hipóteses da envoltória e do cálculo

- O cenário climático inicial é ilustrativo, com 35 °C de bulbo seco, 24 °C de bulbo úmido, solo a 23 °C, meta interior de 24 °C e umidade relativa de 55%. Confira a localidade e o dia de projeto. Esses dados não são uma série meteorológica observada.
- Na ausência de informação, as faces sem vizinho começam como externas. Para um quarto dentro de casa, compare **Frente e faces com janela** ou **Só faces com janela**. Também é possível considerar todas internas. A preferência afeta apenas faces sem condição definida e a fração livre de contatos. Não se criam janelas fictícias. Confirme o teto, inicialmente fibrocimento sobre forro de PVC, e o piso, inicialmente solo no térreo e exterior nos demais andares. Lajes vinculadas prevalecem.
- Sem composição informada, os exemplos têm U aproximado em W/(m²·K) de 2,44 para parede, 2,71 para cobertura padrão, 3,95 para piso, 2,48 para porta e 5,7 para vidro, com SHGC 0,75. Consulte **Hipóteses e materiais** para verificar os valores efetivos. No modelo dinâmico, o motor trata os filmes superficiais.
- A triagem soma ganhos positivos de condução U × área líquida × diferença de temperatura, pessoas, iluminação, equipamentos e ar externo pela diferença de entalpia do ar úmido. As trocas com ambientes vizinhos são desprezadas. O caso solar usa, como ensaio de sensibilidade editável, 400 W/m² em uma orientação de fachada de maior ganho e 800 W/m² na cobertura. A parcela de vidro usa área × SHGC × irradiância. Nos opacos, soma-se ao cálculo de condução a parcela U × área × absortância × irradiância / 20, com coeficiente externo de 20 W/(m²·K). Usa-se a absortância da camada externa ou 0,6 na falta dela.
- A aproximação dispensa atraso térmico, armazenamento, trajetória solar, sombras e escoamento por vãos. Não some ganhos máximos individuais para dimensionar o prédio. Use o pico simultâneo do ensaio dinâmico, após conferir os dados e as simplificações.

### Base das escolhas

O [estudo residencial do LabEEE](https://labeee.ufsc.br/sites/default/files/documents/PRODUTO1.pdf) e o [material didático da UFSC](https://labeee.ufsc.br/sites/default/files/disciplinas/Aula%20-%20NBR15575%20-%20Diretrizes%20const%20para%20hab.pdf) orientaram as hipóteses residenciais. As tabelas A.1 e A.2 da [INI-C de dezembro de 2020](https://labeee.ufsc.br/sites/default/files/documents/INIC_Dez_2020.pdf) serviram de referência para ocupação, equipamentos e duração de uso em escritórios e ensino superior. O Vão adapta essas referências de avaliação energética para comparação preliminar.

Os coeficientes de ar externo seguem as categorias de sala universitária, escritório e biblioteca da [tabela 6-1 da ASHRAE 62.1-2022, adendo w](https://www.ashrae.org/file%20library/technical%20resources/standards%20and%20guidelines/standards%20addenda/62_1_2022_w_20250930.pdf), assumindo mistura ideal. As expressões simplificadas usam os conceitos de [ganhos térmicos e temperatura sol-ar](https://handbook.ashrae.org/Handbooks/F17/SI/f17_ch18/f17_ch18_si.aspx) e [psicrometria](https://github.com/psychrometrics/psychrolib/blob/master/src/c/psychrolib.c). O cenário de três pessoas na sala, as densidades de luz de 9 e 4 W/m², equipamentos da biblioteca, horários específicos, radiação, clima e demais escolhas operacionais são hipóteses editáveis ou de comparação do Vão. O procedimento não verifica conformidade normativa.


## Levantamento e revisão

### Um quarto durante a vistoria

1. Abra **Vistoria rápida**. Preencha as três dimensões internas, o azimute da frente, o piso, a cobertura e o que há do outro lado de cada face. A orientação vale para todo o prédio. A indicação manual de vizinho vale para a parcela sem contato geométrico.
2. Selecione parede e elemento, toque em **Adicionar** e ajuste a posição. Uma grelha pode ficar sob uma janela. Dois vãos precisam de pelo menos 5 cm de separação na horizontal ou na vertical.
3. Registre a fonte das dimensões e a confiança nas medidas. Em **Origem de cada parâmetro**, registre separadamente o que veio da planta e o que foi medido ou estimado. Cada abertura tem fonte própria. **Salvar vistoria** reúne as edições em uma operação de histórico.
4. Abra **Uso e zona** para registrar pessoas, iluminação e equipamentos em watts totais, vazões em m³/h, temperatura, umidade, horário e observações. Deixe vazio o dado desconhecido. Zero indica ausência de contribuição.
5. Salve o projeto em JSON. Use **Revisão** para localizar o que ficou pendente e **Ficha** para conferir as áreas.

Para avaliar o tempo em campo, registre separadamente a medição física, o preenchimento e a conferência. Testes automáticos de interface não medem esse tempo.

### Um bloco de salas de aula

- Ao duplicar um pavimento, confirme a adaptação para numerar a cópia, diferenciar suas zonas e vincular as lajes coincidentes. Cancelar a adaptação mantém uma cópia literal. **Desfazer** remove o andar recém-criado.
- Em **Revisão**, filtre por nome, zona, pavimento ou pendência. **Marcar visíveis** adiciona as linhas à seleção. A seleção permanece ao mudar o filtro. Use **Limpar** para recomeçar.
- Em **Ações em lote**, numere por andar e tipo, ajuste o pé-direito, vincule lajes, copie um perfil de uso, agrupe zonas ou aplique condições e materiais por orientação. Os setores N, L, S e O têm 90° de abrangência. O filtro de fachada vale para paredes e vidros. Os pisos e tetos recebem alterações somente onde sobra área sem laje vinculada.
- O controle de preservação mantém condições e materiais já preenchidos. Para proteger também nome, altura e perfil de uma sala excepcional, marque **Preservar este ambiente nas ações em lote** em sua vistoria. Confira a prévia e aplique. Uma operação de **Desfazer** recupera o lote.
- Antes de mover ou redimensionar, confira o aviso de salas deslocadas, vínculos perdidos e superfícies descobertas. Por exemplo, afastar 1 cm um corredor ligado por seis portas pode desvincular as seis cópias. Cancele a alteração ou use **Revisão → Encaixar** na linha do corredor. **Manter folga** registra a separação como intencional para aquela posição. A área sem vizinho exige uma condição de contorno própria.

### Biblioteca, espaços conjugados e laboratórios

Em **Cobertura** ou **Ficha**, abra **Laje entre pisos** pelo ambiente inferior. A coincidência em planta é uma proposta. Confirme o contato depois de conferir a cota ou edite a composição da laje para confirmar. A vinculação é por ambiente inferior e se aplica às projeções coincidentes e alinhadas. No exemplo de um salão de 96 m² e acervo de 48 m² sobre metade dele, a laje usa 48 m² e a cobertura original segue valendo nos outros 48 m². **Desvincular** restaura as condições originais.

Uma zona em branco mantém controle individual. Dê o mesmo nome de zona a ambientes que compartilham controle e ar, como estar e cozinha integrados. Uma passagem interna é contabilizada uma vez no resumo da zona. Aberturas entre zonas indicam o destino. Ambientes com horários ou metas incompatíveis devem ser separados ou revisados. Para laboratórios iguais com usos distintos, copie o perfil e ajuste equipamentos, exaustão e reposição. A revisão avisa quando a exaustão supera a soma de ar externo e reposição registrados.

### Ensaio com EnergyPlus 25.1

1. Abra **Revisão → EnergyPlus**. Resolva os conflitos de vãos e as folgas. Confirme lajes e cotas. Preencha os dados do dia de projeto. As condições iniciais são fictícias. Confira todas as hipóteses apresentadas antes de baixar o epJSON. Salve também o JSON editável com as condições do ensaio.
2. Com o EnergyPlus 25.1 instalado no computador, execute na pasta do arquivo, usando uma pasta de saída nova para cada ensaio.

```sh
energyplus -d saida vao.epJSON
```

3. Verifique a conclusão e os avisos em `saida/eplusout.err`. No mesmo painel do Vão, abra `saida/eplusout.csv`. O leitor confere identificadores do modelo, colunas e os 144 intervalos de dez minutos. Mostra o pico total de cada zona climatizada e o maior valor da soma das potências no mesmo instante. Alterações feitas diretamente no epJSON não são rastreadas pelo editor.

O ensaio usa resfriamento ideal durante um dia de verão com céu limpo e uma faixa de operação diária por zona. As cargas internas e o sistema usam o mesmo horário, inclusive quando a operação atravessa a meia-noite. A atividade segue o perfil ou a substituição global escolhida nas condições avançadas. Há modelos de exemplo para materiais ausentes. Confirme as hipóteses do ensaio antes de exportar.

A cobertura é plana no cálculo e o brise é aproximado por uma proteção horizontal. Divisórias na mesma zona usam massa interna pela área líquida de uma face. O ensaio não calcula infiltração ou escoamento por vãos permanentes. Na envoltória e entre zonas, estes vãos ficam fechados por parede equivalente. Apenas o ar externo efetivo para a zona climatizada alimenta o sistema ideal. Exaustão e reposição especiais ficam no cadastro para análise separada. Confira essas simplificações antes de interpretar o resultado, sobretudo em laboratórios e ambientes com ventilação permanente. O ensaio não seleciona equipamentos.

## Edição pela cena 3D

1. Em **Sala**, informe as medidas internas em metros. O azimute da frente vale para todos os andares e independe da posição da câmera. O norte corresponde a 0° e o leste a 90°.
2. Toque em uma parede para pausar o giro e adicionar um vão. A posição é medida da esquerda para a direita para quem olha de fora. Em **Paredes → Detalhes**, também é possível copiar os vãos de uma face e colá-los em outra, ou adicionar proteção solar.
3. Use **Sala → Piso e norte** para definir o piso e **Cobertura** para indicar o que há acima do teto. Os valores iniciais da edição térmica são exemplos. Confira as hipóteses e registre as fontes.
4. Confira em **Ficha** a área de piso, o volume, as áreas brutas e opacas, as aberturas, os contatos e as propriedades informadas.
5. Toque em **Salvar** para baixar o projeto em JSON. Use **Abrir** para continuar em outro aparelho ou em uma nova versão do aplicativo.

## Passagens e ventilação permanente

Em **Paredes**, selecione uma face e toque em **+ Vão livre**. A passagem inicial tem 1,50 × 2,10 m quando há espaço. Edite a largura, a altura, a distância da esquerda e a altura da base. **Passa-pratos** eleva a base para 1,10 m e ajusta a altura para 1 m. **Passagem** retorna ao piso. **Até o teto** mantém a base.

Se não houver outros elementos de abertura na face, **Abrir toda a face** remove a área opaca até os limites da parede. Se o vizinho ocupar só parte da face, **Abrir trecho com nº …** ajusta o vão ao comprimento e à altura em comum. Os ambientes continuam separados no cadastro. Os atalhos definem medidas fixas, que devem ser conferidas após mover ou redimensionar as salas.

Em **+ Grelha** ou **+ Cobogó**, informe a porcentagem de área livre da peça. O valor inicial de 50% é um exemplo. A ficha desconta o retângulo inteiro da alvenaria e informa separadamente a área livre geométrica. Uma grelha de 0,80 × 0,40 m com 40% livres resulta em 0,128 m² livres e 0,32 m² de recorte. A área livre dos vãos permanentes não inclui janelas e portas operáveis.

A ficha contabiliza cada lado em sua respectiva sala. No resumo do pavimento em JSON, `areaLivre_m2` conta cada vão vinculado uma única vez. Resolva conflitos de sincronização antes de usar os totais. O programa não atribui U de porta, vidro ou parede a essas aberturas. Não estima vazão, trocas de ar ou condução na parcela sólida de grelhas e cobogós.

## Modelos de parede e cobertura

Em **Paredes → Detalhes → Propriedades térmicas → Modelos de parede**, escolha entre bloco cerâmico, bloco de concreto, concreto maciço, drywall simples ou com lã mineral, painel sanduíche e madeira. Edite a composição antes de aplicar. Os dados são exemplos sem validação normativa.

Em **Cobertura → Telhado**, combine telha de fibrocimento, cerâmica, metálica ou sanduíche com EPS com forro de PVC, gesso ou madeira, laje ou a opção sem forro. Também há laje exposta, laje com isolamento, laje com forro de gesso e pavimento acima. A opção **Em aberto** deixa a caracterização pendente.

O desenho do telhado é esquemático. A inclinação não altera a área ou o volume calculado. Sem forro, use o pé-direito médio para estimar o volume. Em **Cobertura → Propriedades térmicas**, a composição sugerida segue a escolha do topo. Confira os materiais, as resistências superficiais e a condição do entreforro. A composição só é gravada ao tocar em **Aplicar**. Mudar o topo com uma composição já aplicada pede confirmação para retirá-la. **Desfazer** recupera o estado anterior.

## Experimento com dois pavimentos

1. Comece com a sala padrão de 5 × 4 m. Em **Pavimento**, toque em **+ U** e **Editar nº 2**. A sala em U mede 6 × 6 m por fora, com faixa frontal de 3 m e duas alas de 2 m. Sua área de piso é 30 m².
2. Em **Paredes**, escolha **Recuo → Detalhes → Encaixar sala no recuo**. O editor cria uma sala de 2 × 3 m que toca três paredes do U. O total do piso passa de 50 para 56 m².
3. Edite a sala nº 3 e crie uma porta na frente. Volte ao recuo da sala nº 2 para conferir a mesma porta pelo outro lado.
4. Em **Pavimento → Andares**, escolha **Duplicar piso**. Confira os 112 m² acumulados em **Prédio**. Para copiar apenas uma parte, marque os ambientes na lista e escolha **Só marcados**. As cópias são independentes do andar de origem.

## Convenções de modelagem

- O canto frontal esquerdo é a origem do ambiente. X cresce para a direita e Y para os fundos em planta. As espessuras desenhadas são ilustrativas. Os novos ambientes em L e U são polígonos ortogonais únicos de seis ou oito lados. A abertura do recuo fica voltada para os fundos. As alas, os recuos e a faixa frontal devem ter pelo menos 30 cm. Uma nova sala precisa de 1 m em cada direção.
- Em **Mover na planta**, arraste para mover ou use o ponto laranja para redimensionar. A grade de encaixe é de 10 cm. **Posição X/Y** permite informar coordenadas. Ao resolver uma colisão, o ambiente manipulado fica fixo. Os demais podem se deslocar em cadeia pelo menor deslocamento disponível em X ou Y a cada passo. O algoritmo não otimiza o pavimento inteiro. Confira o resultado e use **Desfazer** se necessário.
- Uma divisória usa o comprimento de contato e a menor altura. A composição mais recentemente aplicada prevalece no trecho comum. Para camadas, o lado oposto inverte a ordem e troca Rsi e Rse. Em empate entre composições existentes, prevalece a do ambiente de menor índice. O trecho sem vizinho mantém a composição própria e pode exigir caracterização adicional.
- Um vão compatível ganha uma cópia vinculada na parede vizinha. Ao editá-lo pelo outro lado, esse lado assume o original. Ao separar os ambientes, fica apenas o original. Copiar um único ambiente preserva os vãos visíveis. Aberturas em conflito, cortadas por um limite de vizinhança ou sem folga suficiente exigem ajuste manual. Um aviso nas duas faces identifica o problema. A ficha omite UA da parede afetada até a correção.
- Em vista de conjunto as coberturas ficam ocultas. A cota do andar seguinte usa o maior pé-direito do piso ou 2,4 m em piso vazio. A projeção entre níveis indica coincidência em planta. A condição térmica vertical precisa ser conferida pelo projetista.

## Propriedades e biblioteca local

Abra **Propriedades térmicas** para editar uma parede, porta, janela, piso ou cobertura. Cada camada mostra o material e a espessura ou resistência. Toque na camada para abrir seus campos. Use **Biblioteca de composições** para salvar e aplicar conjuntos compatíveis. **Materiais salvos** está disponível em cada camada. A aplicação cria uma cópia. Editar ou excluir um item da biblioteca preserva os dados já aplicados.

Para camadas em série, R inclui as resistências superficiais, U = 1/R e UA = U × área. A capacidade por área soma espessura × densidade × calor específico das camadas com massa. O resultado é parcial para camadas com apenas a resistência informada. A ficha desconta os vãos e separa os trechos de parede por vizinho. Piso e cobertura usam a projeção horizontal. Confira os filmes superficiais e a ordem das camadas conforme a situação.

UA é uma condutância em W/K. O navegador prepara o modelo e lê o resultado de uma execução externa do EnergyPlus.

## Arquivos e recuperação

- O editor tenta manter o último projeto no armazenamento local do navegador após cada alteração confirmada. A recuperação depende do navegador, do perfil, do endereço ou caminho do arquivo e do espaço disponível. Uma nova sessão, outro arquivo, limpeza de dados ou navegação privada podem impedir a recuperação. Faça cópias em JSON regularmente.
- O JSON inclui os dados aplicados ao projeto. A biblioteca de itens reutilizáveis fica no navegador. Desfazer e refazer têm histórico de até 40 operações na sessão atual.
- O formato `Vao/6` mantém os dados editáveis em `levels`, `floor` e `active`. Os índices começam em zero. Os vínculos e o resumo são derivados da geometria. A exportação inclui zonas, revisão, hipóteses e condições climáticas quando registradas. Abra projetos com perfis e horários noturnos na versão 6.1 ou posterior. São aceitos também `Sala/1`, `Vao/2`, `Vao/4` e `Vao/5`. Os módulos antigos em L e U continuam separados para preservar a modelagem original. O limite de abertura é de 50 MB. Sobreposições no mesmo andar são recusadas.

## Desenvolvimento

Use Node.js 22 ou posterior. Na raiz do repositório, execute

```sh
npm ci
npm run check
npm run test:browser
npm run test:workflows
```

Os dois últimos comandos usam o Chrome instalado. Defina `ENERGYPLUS` com o caminho do executável 25.1 para incluir simulação e leitura do CSV no último teste. Para outro executável Chromium, defina `CHROME_PATH`. A variável opcional `SHOTS` indica uma pasta existente para capturas de teste.

| Caminho | Responsabilidade |
|---|---|
| src/domain/openings.js e constructions.js | Tipos de abertura, área livre e modelos construtivos |
| src/domain/footprint.js | Contornos, faces, recuos e áreas |
| src/domain/geometry.js | Projeções, contatos, colisões e totais |
| src/domain/shared.js | Vínculos, cópias e áreas opacas por trecho |
| src/domain/room.js, thermal.js e project.js | Ambientes, materiais, validação, histórico e formato do arquivo |
| src/domain/defaults.js e estimate.js | Perfis, preenchimento em memória e estimativa instantânea |
| src/domain/review.js e energy.js | Revisão, lotes, zonas, lajes, epJSON e leitura do CSV |
| src/storage.js | Rascunho e biblioteca local |
| src/render | Cena Three.js e planta SVG |
| src/ui/workspace.js | Alturas do painel, navegação por seção e busca |
| src/ui | Painéis, formulários e estilos |
| src/app.js | Comandos e seleção atual |
| scripts/build.js | Geração do HTML com JS, CSS e licença do Three.js |
| tests | Verificações de domínio e fluxo de uso com Playwright |

Edite os arquivos em `src`. Rode `npm run build` e inclua o `index.html` gerado ao publicar. O aplicativo final dispensa instalação de Node.
