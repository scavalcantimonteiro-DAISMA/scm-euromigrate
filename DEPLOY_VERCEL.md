# Deploy na Vercel + Instalação no iPhone (SCM Tech • EuroMigrate)

## 1. Subir para a Vercel (2 minutos)
1. Suba a pasta `app-vercel` para um repositório no GitHub (ou use `npx vercel` direto na pasta `app-vercel`).
2. Na Vercel, crie um novo projeto apontando para `app-vercel` (**Framework Preset: Other**).
3. Clique em **Deploy**.

---

## 2. Instalar no iPhone (com a Logomarca SCM Tech)
1. Abra a URL da Vercel no **Safari do iPhone**.
2. Toque no ícone **Compartilhar** (quadrado com seta para cima).
3. Toque em **Adicionar à Tela de Início**.
4. Pronto! O app **EuroMigrate** aparecerá na tela do iPhone com o ícone exclusivo da **SCM Tech**.

---

## 3. Ativar Notificações Constantes no iPhone (Modo Rápido sem Banco)
A forma mais rápida e 100% gratuita de receber **push constante no iPhone** vindo da Vercel:
1. Instale o app gratuito **ntfy** na App Store do iPhone.
2. No app ntfy, clique em **+** e inscreva-se em um tópico secreto seu (ex: `scm-euromigrate-vagas-2026`).
3. No painel da **Vercel -> Settings -> Environment Variables**, adicione:
   - `NTFY_TOPIC` = `scm-euromigrate-vagas-2026`
4. *(Opcional — E-mail na nuvem)*: adicione também `RESEND_API_KEY` e `ALERT_EMAIL`.
5. O Cron da Vercel (`vercel.json`) rodará automaticamente todos os dias enviando as melhores vagas direto para o seu iPhone (e você pode testar a hora que quiser acessando `https://SEU-APP.vercel.app/api/cron`).
