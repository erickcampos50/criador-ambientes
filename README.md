# Vão 4 · revisão
Abra index.html no Chrome com WebGL 2. O projeto roda localmente. Salve em JSON antes de sair.
Em Pavimento, toque em Exemplo 3 pisos. Use P1 e Transp. para editar o andar intermediário. Na planta, arraste os retângulos ou o ponto de canto. X cresce à direita e Y para os fundos. Use Editar para trabalhar na sala isolada. As caixas têm espessura apenas gráfica.
As seleções são usadas imediatamente para criar andares e se apagam ao redesenhar o painel.
## Desenvolvimento
Com Node 22+, Bash e Python 3, execute npm install e npm run build. Testes de contato e colisão com node tests.mjs. O arquivo vao.bundle recupera o histórico via git clone vao.bundle vao.
## Limites
L/U combinam salas independentes. Há seleção de posição e ajuste de um canto retangular. A altura entre pisos é o maior pé-direito do piso, mínimo 2,4 m. A sobreposição horizontal é uma projeção geométrica, sem validação estrutural. O cálculo de contatos não sincroniza as duas faces, vãos ou composições e não recorta trechos automaticamente. Revise após deslocamentos. Fachada é uma vista ortográfica quase frontal. Não há simulação de carga, IFC ou EnergyPlus. Os brises têm cinco lâminas fixas. O pavimento oculta telhados. Para retornar à aparência da sala use Editar.
