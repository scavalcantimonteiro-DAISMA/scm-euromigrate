import { coletarVagas } from './_scraper.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const isFresh = Boolean(req.query?.t || req.query?.fresh);
  res.setHeader(
    'Cache-Control',
    isFresh ? 'no-store' : 's-maxage=300, stale-while-revalidate=600'
  );

  try {
    const vagas = await coletarVagas();
    res.status(200).json({
      atualizado_em: new Date().toISOString(),
      total: vagas.length,
      vagas
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
