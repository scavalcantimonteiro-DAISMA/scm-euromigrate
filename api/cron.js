import webpush from 'web-push';
import { coletarVagas } from './_scraper.js';

export default async function handler(req, res) {
  try {
    const vagas = await coletarVagas();
    const topVagas = vagas.filter(v => v.score >= 50).slice(0, 8);
    const resumo = topVagas
      .slice(0, 5)
      .map(v => `• [${v.pais}] ${v.titulo} (${v.empresa}) - Score ${v.score}`)
      .join('\n');

    const resultados = { total: vagas.length, top: topVagas.length, enviados: [] };

    // 1. Notificacao instantanea iPhone/Android via ntfy.sh (zero banco necessario)
    if (process.env.NTFY_TOPIC && topVagas.length > 0) {
      const primeira = topVagas[0];
      await fetch(`https://ntfy.sh/${encodeURIComponent(process.env.NTFY_TOPIC)}`, {
        method: 'POST',
        headers: {
          'Title': `SCM Tech EuroMigrate: ${topVagas.length} vagas top hoje`,
          'Priority': 'high',
          'Tags': 'briefcase,eu',
          'Click': primeira.url
        },
        body: resumo
      });
      resultados.enviados.push('ntfy');
    }

    // 2. Web Push Nativo (iPhone PWA na Tela de Inicio) via Vercel KV
    const kvUrl = process.env.KV_REST_API_URL;
    const kvToken = process.env.KV_REST_API_TOKEN;
    if (kvUrl && kvToken && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && topVagas.length > 0) {
      webpush.setVapidDetails(
        `mailto:${process.env.ALERT_EMAIL || 'contato@scmtech.com.br'}`,
        process.env.VAPID_PUBLIC_KEY,
        process.env.VAPID_PRIVATE_KEY
      );

      const idxRes = await fetch(`${kvUrl}/smembers/push_subs_index`, {
        headers: { Authorization: `Bearer ${kvToken}` }
      });
      const idxJson = await idxRes.json();
      const keys = idxJson?.result || [];

      const payload = JSON.stringify({
        title: `SCM EuroMigrate: ${topVagas.length} vagas em destaque`,
        body: `${topVagas[0].titulo} (${topVagas[0].pais}) e mais ${Math.max(0, topVagas.length - 1)}`,
        url: topVagas[0].url
      });

      for (const key of keys) {
        const subRes = await fetch(`${kvUrl}/get/${encodeURIComponent(key)}`, {
          headers: { Authorization: `Bearer ${kvToken}` }
        });
        const subJson = await subRes.json();
        if (!subJson?.result) continue;
        const sub = typeof subJson.result === 'string' ? JSON.parse(subJson.result) : subJson.result;
        try {
          await webpush.sendNotification(sub, payload);
        } catch {
          // ignore expired subscription
        }
      }
      resultados.enviados.push('webpush');
    }

    // 3. Email via Resend (opcional)
    if (process.env.RESEND_API_KEY && process.env.ALERT_EMAIL && topVagas.length > 0) {
      const listaHtml = topVagas.map(v =>
        `<li><strong>${v.titulo}</strong> (${v.empresa} • ${v.pais} • Score ${v.score}) — <a href="${v.url}">Inscrever-se</a></li>`
      ).join('');

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: 'SCM EuroMigrate <onboarding@resend.dev>',
          to: [process.env.ALERT_EMAIL],
          subject: `[SCM EuroMigrate] ${topVagas.length} vagas Telecom/Vendas na Europa`,
          html: `<h2>Vagas em destaque hoje</h2><ul>${listaHtml}</ul>`
        })
      });
      resultados.enviados.push('resend_email');
    }

    res.status(200).json({ ok: true, ...resultados });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
