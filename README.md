# Vão 5.0

Editor 3D de ambientes para levantamentos de campo. Permite descrever a geometria e as propriedades térmicas de uma sala ou de vários pavimentos. Funciona no navegador, sem cadastro ou envio dos levantamentos para um servidor.

[Baixar o aplicativo](https://github.com/erickcampos50/criador-ambientes/raw/refs/heads/main/index.html) · [Ver o arquivo no GitHub](./index.html)

Abra o arquivo `index.html` em um navegador com WebGL 2. Esse arquivo inclui o aplicativo completo, com Three.js incorporado. No celular, abra no navegador em vez da prévia de documentos do gerenciador de arquivos.

## Primeiro levantamento

1. Em **Sala**, informe as medidas internas em metros. O azimute da frente vale para todos os andares e independe da posição da câmera. O norte corresponde a 0° e o leste a 90°.
2. Toque em uma parede para pausar o giro e adicionar um vão. A posição é medida da esquerda para a direita para quem olha de fora. Em **Paredes**, também é possível copiar os vãos de uma face e colá-los em outra, ou adicionar proteção solar.
3. Use **Sala** para definir o piso e **Cobertura** para indicar o que há acima do teto. Os valores iniciais da edição térmica são exemplos. Confira as hipóteses e registre as fontes.
4. Confira em **Ficha** a área de piso, o volume, as áreas brutas e opacas, as aberturas, os contatos e as propriedades informadas.
5. Toque em **Salvar** para baixar o projeto em JSON. Use **Abrir** para continuar em outro aparelho ou em uma nova versão do aplicativo.

## Experimento com dois pavimentos

1. Comece com a sala padrão de 5 × 4 m. Em **Pavimento**, toque em **+ U** e **Editar nº 2**. A sala em U mede 6 × 6 m por fora, com faixa frontal de 3 m e duas alas de 2 m. Sua área de piso é 30 m².
2. Em **Paredes**, escolha **Recuo** e **Encaixar sala no recuo**. O editor cria uma sala de 2 × 3 m que toca três paredes do U. O total do piso passa de 50 para 56 m².
3. Edite a sala nº 3 e crie uma porta na frente. Volte ao recuo da sala nº 2 para conferir a mesma porta pelo outro lado.
4. Em **Pavimento**, escolha **Duplicar piso**. Confira os 112 m² acumulados em **Prédio**. Para copiar apenas uma parte, marque os ambientes na lista e escolha **Só marcados**. As cópias são independentes do andar de origem.

## Convenções de modelagem

- O canto frontal esquerdo é a origem do ambiente. X cresce para a direita e Y para os fundos em planta. As espessuras desenhadas são ilustrativas. Os novos ambientes em L e U são polígonos ortogonais únicos de seis ou oito lados. A abertura do recuo fica voltada para os fundos. As alas, os recuos e a faixa frontal devem ter pelo menos 30 cm. Uma nova sala precisa de 1 m em cada direção.
- Em **Mover na planta**, arraste para mover ou use o ponto laranja para redimensionar. A grade de encaixe é de 10 cm. **Posição X/Y** permite informar coordenadas. Ao resolver uma colisão, o ambiente manipulado fica fixo. Os demais podem se deslocar em cadeia pelo menor deslocamento disponível em X ou Y a cada passo. O algoritmo não otimiza o pavimento inteiro. Confira o resultado e use **Desfazer** se necessário.
- Uma divisória usa o comprimento de contato e a menor altura. A composição mais recentemente aplicada prevalece no trecho comum. Para camadas, o lado oposto inverte a ordem e troca Rsi e Rse. Em empate entre composições existentes, prevalece a do ambiente de menor índice. O trecho sem vizinho mantém a composição própria e pode exigir caracterização adicional.
- Um vão compatível ganha uma cópia vinculada na parede vizinha. Ao editá-lo pelo outro lado, esse lado assume o original. Ao separar os ambientes, fica apenas o original. Copiar um único ambiente preserva os vãos visíveis. Aberturas em conflito, cortadas por um limite de vizinhança ou sem folga suficiente exigem ajuste manual. Um aviso nas duas faces identifica o problema. A ficha omite UA da parede afetada até a correção.
- Em vista de conjunto as coberturas ficam ocultas. A cota do andar seguinte usa o maior pé-direito do piso ou 2,4 m em piso vazio. A projeção entre níveis indica coincidência em planta. A condição térmica vertical precisa ser conferida pelo projetista.

## Propriedades e biblioteca local

Abra **Propriedades térmicas** para editar uma parede, porta, janela, piso ou cobertura. Use **Biblioteca de composições** para salvar e aplicar conjuntos compatíveis. **Materiais salvos** está disponível em cada camada. A aplicação cria uma cópia. Editar ou excluir um item da biblioteca preserva os dados já aplicados.

Para camadas em série, R inclui as resistências superficiais, U = 1/R e UA = U × área. A capacidade por área soma espessura × densidade × calor específico das camadas com massa. O resultado é parcial para camadas com apenas a resistência informada. A ficha desconta os vãos e separa os trechos de parede por vizinho. Piso e cobertura usam a projeção horizontal. Confira os filmes superficiais e a ordem das camadas conforme a situação.

UA é uma condutância em W/K. O editor não calcula carga térmica, não simula o solo ou o entreforro e não executa o EnergyPlus.

## Arquivos e recuperação

- O editor tenta manter o último projeto no armazenamento local do navegador após cada alteração confirmada. A recuperação depende do navegador, do perfil, do endereço ou caminho do arquivo e do espaço disponível. Uma nova sessão, outro arquivo, limpeza de dados ou navegação privada podem impedir a recuperação. Faça cópias em JSON regularmente.
- O JSON inclui os dados aplicados ao projeto. A biblioteca de itens reutilizáveis fica no navegador. Desfazer e refazer têm histórico de até 40 operações na sessão atual.
- O formato `Vao/5` mantém os dados editáveis em `levels`, `floor` e `active`. Os índices começam em zero. Os vínculos e o resumo são derivados da geometria. São aceitos também `Sala/1`, `Vao/2` e `Vao/4`. Os módulos antigos em L e U continuam separados para preservar a modelagem original. O limite de abertura é de 50 MB. Sobreposições no mesmo andar são recusadas.

## Desenvolvimento

Use Node.js 22 ou posterior. Na raiz do repositório, execute

```sh
npm ci
npm run check
npm run test:browser
```

O último comando usa o Chrome instalado. Para outro executável Chromium, defina `CHROME_PATH`. A variável opcional `SHOTS` indica uma pasta existente para capturas de teste.

| Caminho | Responsabilidade |
|---|---|
| src/domain/footprint.js | Contornos, faces, recuos e áreas |
| src/domain/geometry.js | Projeções, contatos, colisões e totais |
| src/domain/shared.js | Vínculos, cópias e áreas opacas por trecho |
| src/domain/room.js, thermal.js e project.js | Ambientes, materiais, validação, histórico e formato do arquivo |
| src/storage.js | Rascunho e biblioteca local |
| src/render | Cena Three.js e planta SVG |
| src/ui | Painéis, formulários e estilos |
| src/app.js | Comandos e seleção atual |
| scripts/build.js | Geração do HTML com JS, CSS e licença do Three.js |
| tests | Verificações de domínio e fluxo de uso com Playwright |

Edite os arquivos em `src`. Rode `npm run build` e inclua o `index.html` gerado ao publicar. O aplicativo final dispensa instalação de Node.
