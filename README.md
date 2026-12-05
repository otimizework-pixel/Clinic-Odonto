# Clinic Odonto

Sistema de gestão para clínicas odontológicas: agenda, prontuário, financeiro, indicadores, IA e WhatsApp.
Feito com **Next.js 16** (hospedado na **Vercel**), **Supabase** (banco Postgres, login, tempo real e arquivos) e **Claude** (IA da Anthropic).

## O que o sistema faz

| Módulo | Onde | O que tem |
|---|---|---|
| Agenda inteligente | `/agenda` | Dia e semana por profissional, horários livres calculados pelo expediente, busca do **próximo horário livre** por procedimento e período, aviso de conflito com opção de encaixe, cores por profissional, atualização em tempo real |
| Agendamento online | `/agendar/<sua-clinica>` | Página pública: o paciente escolhe profissional, dia e horário livre; reconhece pacientes já cadastrados pelo celular; limite contra abuso |
| Confirmações automáticas | `/retornos` + rotina diária | Lembrete por WhatsApp na véspera com link para **confirmar ou cancelar** (`/confirmar/<código>`); envio automático (WhatsApp Business API) ou com um clique pela equipe |
| Alertas de retorno | `/retornos` + rotina diária | Lista de quem está há N meses sem vir (sem consulta futura) e convite para reagendar |
| Prontuário | ficha do paciente | Evoluções com data, profissional e CRO, não editáveis depois de salvas |
| Anamnese | ficha do paciente | Questionário completo com versões; condições de risco viram **alertas** em destaque na agenda e na ficha |
| Odontograma digital | ficha do paciente | 32 dentes, 9 condições, marcação por face (V, L/P, M, D, O/I), observação por dente, salvamento automático |
| Orçamentos | ficha do paciente | Itens do catálogo, desconto e parcelas, envio por WhatsApp; ao aprovar, as parcelas entram em **contas a receber**; marcação de procedimento realizado |
| Receituário via WhatsApp | ficha do paciente | Receitas, atestados e orientações, modelos frequentes, link seguro do documento (`/receita/<código>`) para o paciente abrir, imprimir ou salvar em PDF |
| Preenchimento por voz | anamnese, orçamento, prontuário, receita, assistente | Ditado em português no navegador; a IA transforma a fala em campos preenchidos para revisão |
| Financeiro e fluxo de caixa | `/financeiro` | Receitas e despesas, recorrência, baixa com forma de pagamento, vencidos, gráfico diário de entradas, saídas e saldo, exportação CSV |
| Relatórios e indicadores | `/relatorios` | Atendimentos, taxa de faltas, confirmações, novos pacientes, conversão de orçamentos, faturamento, resultado, ticket médio, procedimentos mais feitos, produção por profissional, despesas por categoria |
| Usuários ilimitados | `/configuracoes` | Convite por e-mail, perfis (Administrador, Dentista, Recepção, Financeiro), bloqueio de acesso |
| Chat da equipe | `/chat` | Canais em tempo real (Geral, Recepção, Clínico, Financeiro) |
| Assistente IA | `/assistente` | Conhece a agenda do dia e os indicadores; escreve mensagens, explica tratamentos, sugere ações |
| Simulador de tratamentos | `/simulador` | Ortodontia (fixo ou alinhadores), implantes e protocolos, lentes, facetas e clareamento, harmonização (toxina, preenchimentos, bioestimulador): valores do seu catálogo, à vista ou parcelado com juros, cronograma, explicação pela IA, geração do orçamento. **Simulação visual** de clareamento e lentes numa foto, com comparação antes e depois |
| Planejamento estratégico e tarefas | `/planejamento` | Metas com progresso automático (faturamento, novos pacientes, atendimentos, orçamentos), matriz FOFA, quadro de tarefas com responsável, prazo e prioridade |
| Personalização | `/configuracoes` | Nome, logotipo, cor, fuso, expediente e intervalo, duração do horário, textos das mensagens, catálogo de procedimentos e preços |
| Check-in | `/checkin/<sua-clinica>` | Totem para tablet: o paciente digita o celular e faz o próprio check-in |
| Painel de atendimentos | `/atendimentos` e `/tv` | Aguardando, na recepção (com tempo de espera), em atendimento e finalizados; chamada do paciente para a sala e **tela de TV** com aviso sonoro |

## Colocar no ar (cerca de 30 minutos)

Você vai precisar de contas gratuitas no **GitHub**, no **Supabase** e na **Vercel**. Para a IA, uma conta paga por uso na **Anthropic** (console.anthropic.com).

### 1. Código no GitHub
Crie um repositório (pode ser privado) e envie esta pasta para ele.

### 2. Banco de dados no Supabase
1. Em [supabase.com](https://supabase.com) crie um projeto. Escolha a região **South America (São Paulo)**.
2. Abra **SQL Editor → New query**, cole todo o conteúdo de `supabase/migrations/0001_schema.sql` e clique em **Run**. Isso cria as tabelas, a segurança por clínica, as funções do agendamento online e o espaço para o logotipo.
3. Em **Authentication → URL Configuration**:
   - **Site URL**: o endereço do app na Vercel (ex.: `https://clinic-odonto.vercel.app`). Volte aqui depois do passo 4 se ainda não souber.
   - **Redirect URLs**: adicione `https://SEU-ENDERECO/auth/callback`.
4. Em **Authentication → Email**, personalize o e-mail de confirmação, se quiser. Para muitos cadastros por dia, configure um SMTP próprio (o envio padrão do Supabase tem limite baixo).
5. Em **Project Settings → API**, copie: *Project URL*, *anon public key* e *service_role key*.

### 3. Chave da IA
Em [console.anthropic.com](https://console.anthropic.com) → **API Keys**, crie uma chave. Defina um limite de gastos mensal em **Billing**. O sistema usa o modelo `claude-opus-5-5`; para trocar, edite `src/lib/ai.ts`.

### 4. Publicar na Vercel
1. Em [vercel.com](https://vercel.com) → **Add New → Project**, importe o repositório.
2. Em **Environment Variables**, cadastre (modelo em `.env.example`):

| Variável | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL do Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key (secreta) |
| `NEXT_PUBLIC_APP_URL` | endereço do app, ex.: `https://clinic-odonto.vercel.app` |
| `ANTHROPIC_API_KEY` | chave da Anthropic |
| `CRON_SECRET` | uma senha longa aleatória (protege a rotina diária) |

3. Clique em **Deploy**. Ao terminar, a Vercel mostra o endereço (URL) do sistema: ele abre em qualquer computador, celular ou tablet.
4. Se o endereço for diferente do que você pôs em `NEXT_PUBLIC_APP_URL` e no Supabase, corrija os dois e faça **Redeploy**.

### 5. Primeiro acesso
1. Abra o endereço, clique em **Criar conta da clínica**, confirme o e-mail e informe o nome da clínica e o endereço do agendamento online.
2. Em **Configurações**: logotipo e cor, **Horários** (sem eles a agenda não mostra horários livres), preços dos **Procedimentos**, seu **CRO** em *Meu perfil*.
3. Em **Equipe e acessos**, convide as pessoas pelo e-mail. Cada uma cria a conta em `/cadastro` com o mesmo e-mail e entra direto na clínica.
4. Divulgue o link de **agendamento online** (Configurações → Links e integrações).

### 6. Domínio próprio (opcional)
Na Vercel: **Project → Settings → Domains → Add** (ex.: `sistema.suaclinica.com.br`) e siga as instruções de DNS. Depois atualize `NEXT_PUBLIC_APP_URL` e as URLs do Supabase.

### 7. WhatsApp automático (opcional)
Sem esta etapa, tudo funciona: os botões verdes abrem o WhatsApp com a mensagem pronta e a equipe só toca em *Enviar*.

Para envio **sem ninguém clicar** (lembretes da véspera e alertas de retorno, todo dia às 8h de Brasília):
1. Crie um app na [Meta for Developers](https://developers.facebook.com) com o produto **WhatsApp** e um número da clínica.
2. Em **WhatsApp Manager → Modelos de mensagem**, crie dois modelos de categoria *Utilidade*, idioma *Português (BR)*, cujo corpo seja só `{{1}}`. Exemplos de nome: `lembrete_consulta` e `convite_retorno`. O sistema coloca o texto completo (com o link) nesse parâmetro.
3. Na Vercel, cadastre `WHATSAPP_TOKEN` (token permanente de usuário do sistema), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_LEMBRETE`, `WHATSAPP_TEMPLATE_RETORNO` e `WHATSAPP_TEMPLATE_LANG=pt_BR`, e faça Redeploy.
4. A rotina está em `vercel.json` (`0 11 * * *` = 11h UTC). Para testar na hora:
   ```bash
   curl -H "Authorization: Bearer SEU_CRON_SECRET" https://SEU-ENDERECO/api/cron/lembretes
   ```

A Meta cobra por conversa iniciada pela empresa; confira os preços atuais no painel dela.

## Rodar no seu computador
```bash
npm install
cp .env.example .env.local   # preencha com os dados do Supabase e da Anthropic
npm run dev                  # abre em http://localhost:3000
```

## Segurança e LGPD
- Cada clínica só enxerga os próprios dados: todas as tabelas têm *Row Level Security* no banco, não só no app.
- Financeiro restrito aos perfis Administrador e Financeiro. Ninguém consegue mudar o próprio perfil de acesso.
- As páginas públicas (agendamento, confirmação, check-in, receita) usam funções do banco que devolvem só o necessário. Os links de confirmação e de receita usam códigos aleatórios impossíveis de adivinhar.
- A chave `service_role` fica só no servidor e é usada apenas pela rotina diária.
- A foto da simulação visual não sai do navegador.
- A IA recebe a agenda do dia (nomes e procedimentos) e indicadores; não recebe anamneses nem prontuários. O ditado envia o texto ditado. Informe isso aos pacientes na sua política de privacidade e assine o adendo de tratamento de dados (DPA) da Anthropic e do Supabase.
- Prontuário: o sistema guarda as evoluções sem permitir edição, mas não faz assinatura digital ICP-Brasil. Confira com o seu CRO as exigências de guarda de prontuário e receitas.
- Receitas de antimicrobianos e controlados podem exigir via física ou assinatura digital válida; o link do WhatsApp é para o paciente consultar e imprimir.

## Limitações conhecidas
- Ditado por voz: Chrome, Edge e Safari (o Firefox não tem reconhecimento de voz).
- A agenda mostra os horários no fuso do aparelho de quem está usando; deixe os aparelhos da clínica no fuso dela.
- Não há emissão de nota fiscal, faturamento de convênios (TISS) nem integração com maquininhas de cartão.
- A simulação visual é ilustrativa (clareia e uniformiza a área pintada); não substitui um planejamento digital do sorriso.

## Estrutura
```
supabase/migrations/0001_schema.sql   banco completo (tabelas, segurança, funções públicas)
src/app/(app)/...                     telas da equipe (login obrigatório)
src/app/agendar|confirmar|checkin|receita   páginas públicas dos pacientes
src/app/tv                            tela de chamada da recepção
src/app/api/ia/*                      IA: assistente e ditado estruturado
src/app/api/cron/lembretes            rotina diária de lembretes e retornos
src/components/                       agenda, odontograma, voz, gráficos
src/lib/                              Supabase, WhatsApp, IA, formatação
```
