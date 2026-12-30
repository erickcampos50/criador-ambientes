# Vão 4.2

Editor 3D para levantar a geometria e as propriedades térmicas de ambientes. O projeto é guardado em JSON no aparelho do usuário. A aplicação não envia os levantamentos a um servidor.

## Abrir e revisar

Baixe o [index.html](./index.html) pelo botão de download do GitHub e abra em um navegador com WebGL 2. A aplicação está inteira nesse arquivo. Use **Salvar** antes de fechar a página e **Abrir** para continuar o levantamento.

1. Na aba **Sala**, informe dimensões internas em metros. O azimute da frente vale para o prédio inteiro e independe da câmera.
2. Toque na parede para criar uma porta ou janela. A posição começa à esquerda para quem olha a fachada de fora. Em **Propriedades térmicas**, confira os valores de exemplo e registre sua fonte.
3. Confira **Ficha**. Quando houver vizinhos, as áreas de contato são brutas. Um aviso identifica vãos que coincidem com o trecho compartilhado.
4. Em **Pavimento**, adicione ambientes. Em **Mover na planta**, arraste um retângulo ou ajuste o canto laranja do ambiente selecionado. Uma janela aparece em azul e uma porta em laranja. O encaixe usa uma grade de 10 cm e prioriza bordas próximas. Para informar coordenadas, use **Posição X/Y**.
5. Marque ambientes da lista e escolha **Só marcados**, ou crie um andar vazio ou uma cópia completa acima do atual. A cópia é independente. Isolar, Prédio e Transp. controlam a exibição.
6. **Exemplo 3 pisos** abre um edifício de 315 m². Desfazer recupera o projeto anterior durante a sessão. Use Ctrl/Cmd+Z e Ctrl/Cmd+Shift+Z fora dos campos para desfazer e refazer.

## Convenções e limites

- O canto frontal esquerdo define a posição. X cresce para a direita e Y para os fundos em planta. As espessuras desenhadas são ilustrativas. L e U são módulos retangulares independentes.
- As colisões deslocam vizinhos. A ficha informa contatos por interseção horizontal e menor altura. As duas faces continuam independentes. Verifique portas, janelas, proteções e composições dos dois lados. O trecho sem vizinho modelado não é necessariamente externo.
- Em vista de conjunto as coberturas ficam ocultas. O próximo nível começa no maior pé-direito do piso, ou 2,4 m em piso vazio. A projeção entre níveis não comprova contato térmico vertical.
- Para camadas em série, R inclui as duas resistências superficiais, U = 1/R e UA = U × área. A capacidade por área soma espessura × densidade × calor específico das camadas com massa. Sem massa conhecida, o resultado é parcial. UA não representa a carga térmica. O programa não executa EnergyPlus nem dimensiona equipamentos.
- O JSON Vao/4 preserva os dados editáveis em levels, floor e active. Os índices começam em zero. O resumo é recalculado, inclusive na importação de Sala/1 e Vao/2. Arquivos acima de 50 MB ou com ambientes sobrepostos no mesmo andar são recusados. Não há salvamento automático.

## Desenvolvimento

Use Node.js 22 ou posterior. Na raiz do repositório, execute

```sh
npm ci
npm run check
npm run test:browser
```

O último comando usa Chrome instalado. Para outro executável Chromium, defina CHROME_PATH. A variável opcional SHOTS indica uma pasta existente para capturas de teste.

| Caminho | Responsabilidade |
|---|---|
| src/domain | Geometria, salas, propriedades térmicas, validação, histórico e formato do arquivo. Sem DOM ou Three.js |
| src/render | Cena Three.js e planta SVG |
| src/ui | Painéis, formulários, estilos e atualização dos controles |
| src/app.js | Coordenação dos comandos e da seleção atual |
| scripts/build.js | Gera index.html com JS, CSS e licença do Three.js incorporados |
| tests | Verificações de domínio e fluxo real com Playwright |

Edite os arquivos em src. Rode npm run build e inclua o index.html gerado ao publicar. O arquivo de execução não exige instalação de Node.
