# Cenários (versão no formato da aula)

Formato dos slides T03: título, persona, objetivo, e uma narrativa em 2 parágrafos que descreve o que a pessoa faz, o problema que hoje não consegue resolver bem e como o sistema o resolve. Escritos do ponto de vista do utilizador, sem detalhes de implementação.

Os passos foram conferidos com os ecrãs da aplicação (Sprint 5). Os nomes, pontos e datas vêm dos wireframes (Sprint 4, Equipas Alfa e Beta, Release 1.2, 15 de dezembro); o limite de capacidade por equipa e os passos alternativos (aviso de sobrecarga, exportar relatório) vêm dos critérios de aceitação.

---

## C1 — Triagem do backlog com ajuda da IA
**Persona:** P1 Sofia Almeida (Product Owner) · **História:** US1
**Objetivo:** reduzir o tempo gasto a ordenar o backlog.

Sofia começa a manhã com centenas de pedidos de funcionalidades por analisar. Até agora ordenava-os numa folha de cálculo, comparando à mão os votos, o impacto e o esforço de cada um, e acabava por usar critérios diferentes de semana para semana. No portátil, abre o Product Backlog do RoadFlow e vê a lista com os votos, o impacto e o esforço estimados de cada pedido.

Carrega em "Sugerir ordem". O sistema recalcula o impacto e o esforço e mostra uma nova ordem, com o que sobe e o que desce, avisando-a de que ainda não foi aplicada. Sofia confere o topo da lista, aplica a sugestão e troca à mão dois pedidos que sabe terem um prazo comercial. O sistema guarda a ordem final e regista o ajuste, e em poucos minutos o backlog fica pronto para decidir o que aprovar.

---

## C2 — Sugerir o Modo Escuro
**Persona:** P2 Helena Ribeiro (Customer) · **História:** US2
**Objetivo:** comunicar uma ideia à equipa sem esforço.

Helena usa todos os dias uma aplicação de que gosta, mas à noite o ecrã claro cansa-lhe a vista. Até agora, a única forma de sugerir alguma coisa era escrever um email ao apoio ao cliente, sem saber se alguém o lia. Num intervalo, abre o portal do RoadFlow no telemóvel e toca em "Novo pedido".

Escreve o título "Modo Escuro" e uma breve descrição de como a ajudaria, escolhe a categoria "Interface" e as tags "UI" e "Acessibilidade". O formulário é curto e pede só o essencial. Ao submeter, recebe a confirmação de que o pedido foi enviado e passa a poder acompanhá-lo, com o seu estado, em "Os meus pedidos".

---

## C3 — Planear o sprint
**Persona:** P1 Sofia Almeida (Product Owner) · **História:** US3
**Objetivo:** fechar o Sprint Backlog do Sprint 4 sem sobrecarregar nenhuma equipa.

No início do Sprint 4, Sofia tem três funcionalidades aprovadas: Modo escuro, Autenticação por 2FA e Exportar relatórios PDF. Antes, distribuía o trabalho por mensagens e só percebia que uma equipa estava sobrecarregada a meio do sprint. Agora abre o ecrã "Sprint", escolhe o Sprint 4 e vê as funcionalidades aprovadas por atribuir de um lado e a carga de cada equipa do outro.

Atribui o Modo escuro à Equipa Alfa: o sistema atualiza a carga da equipa, o estado da funcionalidade passa a "Em desenvolvimento" e o developer responsável recebe uma notificação. Quando tenta dar à mesma equipa mais trabalho do que cabe no sprint, o sistema avisa da sobrecarga e não deixa avançar, e Sofia passa a tarefa para a Equipa Beta. No fim, fecha o Sprint Backlog, pronto a iniciar.

---

## C4 — Perceber o que bloqueia o trabalho
**Persona:** P3 Tiago Silva (Software Developer) · **História:** US4
**Objetivo:** saber que funcionalidades têm de estar concluídas antes de começar a sua tarefa.

Tiago recebeu a tarefa "Modo escuro". Já lhe aconteceu começar uma tarefa e descobrir dias depois que dependia de trabalho de outra equipa, o que obrigou a parar e a replanear. No monitor, abre a vista de Roadmap e vê as funcionalidades ligadas por setas; a sua tarefa aparece destacada como bloqueada até a "API de votos" estar concluída.

Filtra pelo Sprint 4 para ver apenas as dependências desse sprint e confirma que a API de votos está em curso. Em vez de esperar, começa pela parte da tarefa que não depende dela e deixa o resto para depois, sem ter de perguntar a ninguém.

---

## C5 — Votar nas ideias de outros utilizadores
**Persona:** P2 Helena Ribeiro (Customer) · **História:** US5
**Objetivo:** dar peso às ideias de que também precisa.

Helena quer saber o que mais pessoas pedem e apoiar o que também lhe faz falta. No telemóvel, abre a lista pública de pedidos, ordenada pelos mais votados, e vê "Autenticação por 2FA" com 55 votos. Toca no botão de votar, que é grande e fácil de acertar com uma mão, e o contador sobe e o botão fica marcado.

Mais tarde, arrepende-se de outro voto que deu e toca de novo no botão para o retirar. Cada pessoa só pode votar uma vez em cada pedido, e a Product Owner usa estes votos para perceber o que a comunidade mais quer.

---

## C6 — Acompanhar a velocidade da equipa
**Persona:** P4 Ricardo Neves (Scrum Master) · **História:** US6
**Objetivo:** avaliar a capacidade de entrega da equipa no último sprint.

Ricardo prepara a revisão do sprint. Até agora exportava os dados do quadro de tarefas para uma folha e calculava os tempos à mão, o que levava horas e raramente batia certo. No portátil, abre o separador "Dashboard" e vê, já calculados, o Lead Time e o Cycle Time de cada pedido, quantos pedidos entraram, quantos foram aprovados e rejeitados, a carga de cada equipa e o progresso de cada release.

Filtra por equipa e por sprint para comparar a Equipa Alfa com a Beta e repara que o Cycle Time subiu no último sprint. Exporta um relatório em PDF para levar à reunião, onde a equipa discute as causas com os números à frente.

---

## C7 — Esclarecer uma dúvida técnica na tarefa
**Persona:** P3 Tiago Silva (Software Developer) · **História:** US7
**Objetivo:** esclarecer uma dúvida técnica sem sair da tarefa.

Tiago está a implementar o Modo escuro e tem uma dúvida sobre o limite técnico de tamanho dos ícones. Antes, tinha de sair da ferramenta e escrever à Product Owner por chat, e a resposta ficava perdida longe da tarefa. Agora abre o detalhe da tarefa, onde a área de comentários está no mesmo ecrã da descrição, e escreve a pergunta mencionando "@Sofia".

Ao submeter, o sistema guarda o comentário com a data e a hora e avisa Sofia de que foi mencionada. Sofia responde na própria tarefa, e a resposta fica visível para toda a equipa, que não precisa de repetir a pergunta.

---

## C8 — Planear a release
**Persona:** P1 Sofia Almeida (Product Owner) · **História:** US8
**Objetivo:** agrupar as funcionalidades aprovadas na próxima release principal.

Sofia quer fechar o conteúdo da próxima release. Antes, mantinha o calendário de releases numa folha à parte, que ficava desatualizada em poucos dias. Abre a vista de Milestones, cria a milestone "Release 1.2" com a data de 15 de dezembro e vê, numa lista separada, as funcionalidades aprovadas que ainda não têm milestone.

Arrasta o Modo escuro e outras funcionalidades aprovadas para a milestone, e a barra de progresso da release atualiza-se de imediato. Com tudo no mesmo sítio, Sofia vê de relance o que entra em cada release e o que falta planear.
