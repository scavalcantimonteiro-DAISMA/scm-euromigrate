const CARGO_KW = [
  'sales', 'vendas', 'comercial', 'commercial', 'ventas',
  'regional', 'area manager', 'channel', 'partner', 'b2b',
  'service delivery', 'operations', 'operacoes', 'operações',
  'customer success', 'customer operations', 'head of', 'director',
  'manager', 'gestor', 'gerente', 'account executive', 'account manager'
];

const SETOR_KW = [
  'telecom', 'telecommunications', 'fiber', 'fibra', 'ftth',
  'tv', 'media', 'isp', 'mobile', '5g', 'broadband', 'connectivity',
  'saas', 'bpo', 'contact center', 'sky', 'vodafone', 'digi', 'meo', 'nos', 'telefonica', 'orange'
];

function classificarPais(locText = '', countryCode = '') {
  const l = `${locText} ${countryCode}`.toLowerCase();
  if (l.includes('portugal') || l.includes('lisbon') || l.includes('lisboa') || l.includes('porto') || countryCode === 'PT') {
    return 'Portugal';
  }
  if (l.includes('spain') || l.includes('españa') || l.includes('espanha') || l.includes('madrid') || l.includes('barcelona') || countryCode === 'ES') {
    return 'Espanha';
  }
  return 'Europa/Remoto';
}

function calcularScore(vaga) {
  const texto = `${vaga.titulo} ${vaga.descricao || ''} ${vaga.tags || ''}`.toLowerCase();
  const tituloLow = vaga.titulo.toLowerCase();
  let score = 0;

  if (vaga.pais === 'Portugal') score += 30;
  else if (vaga.pais === 'Espanha') score += 25;
  else if (vaga.pais === 'Europa/Remoto') score += 15;

  if (CARGO_KW.some(kw => tituloLow.includes(kw))) score += 30;
  else if (CARGO_KW.some(kw => texto.includes(kw))) score += 15;

  if (SETOR_KW.some(kw => texto.includes(kw))) score += 25;

  if (vaga.aceita_visto_ou_remoto) score += 15;
  if (texto.includes('portuguese') || texto.includes('português')) score += 10;

  return Math.min(score, 100);
}

async function fetchLandingJobs() {
  try {
    const res = await fetch('https://landing.jobs/api/v1/jobs?limit=50');
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map(j => {
      const locs = (j.locations || []).map(l => `${l.city || ''} ${l.country_code || ''}`).join(', ');
      const countryCode = j.locations?.[0]?.country_code || '';
      const pais = classificarPais(locs, countryCode);
      const texto = `${j.title} ${j.role_description || ''} ${j.main_requirements || ''}`.toLowerCase();
      const hasReloc = Boolean(j.relocation_paid) || texto.includes('visa') || texto.includes('relocation') || Boolean(j.remote);
      const salario = (j.gross_salary_low && j.gross_salary_high)
        ? `${j.currency_code || 'EUR'} ${j.gross_salary_low}-${j.gross_salary_high}`
        : '';

      return {
        id: `lj_${j.id}`,
        titulo: j.title,
        empresa: j.company_name || 'Empresa via Landing.jobs',
        pais,
        localizacao: locs || pais,
        fonte: 'Landing.jobs',
        url: j.url,
        salario,
        aceita_visto_ou_remoto: hasReloc,
        motivo_visto: j.relocation_paid ? 'Relocação Paga (PT/EU)' : (j.remote ? 'Remoto / Internacional' : 'Portugal/UE (Visto D3)'),
        descricao: `${j.role_description || ''} ${j.main_requirements || ''}`,
        tags: (j.tags || []).join(' '),
        data_publicacao: j.published_at || new Date().toISOString()
      };
    });
  } catch {
    return [];
  }
}

async function fetchArbeitnow() {
  try {
    const res = await fetch('https://www.arbeitnow.com/api/job-board-api');
    const json = await res.json();
    const out = [];
    for (const j of json?.data || []) {
      const pais = classificarPais(j.location);
      const texto = `${j.title} ${j.description || ''}`.toLowerCase();
      if (!(pais === 'Portugal' || pais === 'Espanha' || j.visa_sponsorship || j.remote)) continue;
      const aceita = Boolean(j.visa_sponsorship) || Boolean(j.remote) || texto.includes('visa') || texto.includes('relocation');
      out.push({
        id: `ab_${j.slug}`,
        titulo: j.title,
        empresa: j.company_name,
        pais,
        localizacao: j.location || pais,
        fonte: 'Arbeitnow',
        url: j.url,
        salario: '',
        aceita_visto_ou_remoto: aceita,
        motivo_visto: j.visa_sponsorship ? 'Visa Sponsorship' : (j.remote ? 'Remoto' : 'Europa'),
        descricao: j.description || '',
        tags: (j.tags || []).join(' '),
        data_publicacao: new Date((j.created_at || Date.now() / 1000) * 1000).toISOString()
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchRemotive() {
  const out = [];
  for (const cat of ['sales', 'customer-support']) {
    try {
      const res = await fetch(`https://remotive.com/api/remote-jobs?category=${cat}&limit=30`);
      const json = await res.json();
      for (const j of json?.jobs || []) {
        const regiao = (j.candidate_required_location || '').toLowerCase();
        const ok = !regiao || regiao.includes('worldwide') || regiao.includes('anywhere') || regiao.includes('europe') || regiao.includes('latam') || regiao.includes('brazil') || regiao.includes('emea');
        if (!ok) continue;
        out.push({
          id: `rm_${j.id}`,
          titulo: j.title,
          empresa: j.company_name,
          pais: classificarPais(j.candidate_required_location),
          localizacao: j.candidate_required_location || 'Worldwide',
          fonte: 'Remotive',
          url: j.url,
          salario: j.salary || '',
          aceita_visto_ou_remoto: true,
          motivo_visto: `Remoto (${j.candidate_required_location || 'Global'})`,
          descricao: j.description || '',
          tags: (j.tags || []).join(' '),
          data_publicacao: j.publication_date || new Date().toISOString()
        });
      }
    } catch {
      // ignore single category failure
    }
  }
  return out;
}

export async function coletarVagas() {
  const [lj, ab, rm] = await Promise.all([
    fetchLandingJobs(),
    fetchArbeitnow(),
    fetchRemotive()
  ]);

  const todas = [...lj, ...ab, ...rm].map(raw => {
    const score = calcularScore(raw);
    const { descricao, tags, ...limpa } = raw;
    return { ...limpa, score };
  });

  todas.sort((a, b) => b.score - a.score);
  return todas;
}
