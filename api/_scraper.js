const CARGO_KW = [
  'sales', 'vendas', 'venda', 'comercial', 'commercial', 'ventas',
  'regional', 'area manager', 'channel', 'canal', 'canais', 'partner', 'parceiros', 'b2b',
  'service delivery', 'operations', 'operacoes', 'operações', 'operaciones',
  'customer success', 'customer operations', 'atendimento', 'serviços', 'servicos',
  'head of', 'director', 'diretor', 'gestor', 'gerente', 'jefe', 'responsável', 'responsavel',
  'account executive', 'account manager', 'key account', 'business development'
];

const SETOR_KW = [
  'telecom', 'telecomunicações', 'telecomunicacoes', 'telecommunications', 'telecomunicaciones',
  'fiber', 'fibra', 'ftth', 'tv', 'pay tv', 'isp', 'mobile', '5g', 'broadband', 'connectivity',
  'bpo', 'contact center', 'call center', 'sky', 'vodafone', 'digi', 'meo', 'nos', 'altice',
  'telefonica', 'telefónica', 'movistar', 'orange', 'masorange', 'nowo', 'lyca', 'energia'
];

const EXCLUIR_TI_PURO = [
  'developer', 'programador', 'software engineer', 'engenheiro de software',
  'devops', 'sre', 'frontend', 'front-end', 'backend', 'back-end', 'fullstack', 'full-stack',
  'java ', 'python', 'react', 'angular', 'node.js', '.net', 'c#', 'golang', 'rust',
  'qa ', 'quality assurance', 'tester', 'data scientist', 'data engineer', 'machine learning',
  'kubernetes', 'terraform', 'cybersecurity', 'ui/ux', 'product designer', 'sap ',
  'imobiliário', 'imobiliario', 'imobiliária', 'imobiliaria', 'remax', 're/max', 'century 21', 'iad '
];

function decodeHtml(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function classificarPais(locText = '', countryCode = '') {
  const l = `${locText} ${countryCode}`.toLowerCase();
  if (l.includes('portugal') || l.includes('lisbon') || l.includes('lisboa') || l.includes('porto') || l.includes('braga') || l.includes('coimbra') || countryCode === 'PT') {
    return 'Portugal';
  }
  if (l.includes('spain') || l.includes('españa') || l.includes('espanha') || l.includes('madrid') || l.includes('barcelona') || l.includes('valencia') || l.includes('sevilla') || countryCode === 'ES') {
    return 'Espanha';
  }
  return 'Europa/Remoto';
}

function calcularScore(vaga) {
  const tituloLow = vaga.titulo.toLowerCase();
  const texto = `${vaga.titulo} ${vaga.empresa || ''} ${vaga.descricao || ''} ${vaga.tags || ''}`.toLowerCase();

  // Excluir vagas puramente tecnicas de programacao/TI
  if (EXCLUIR_TI_PURO.some(kw => tituloLow.includes(kw))) {
    return 0;
  }

  let score = 0;

  // 1. Pais alvo
  if (vaga.pais === 'Portugal') score += 25;
  else if (vaga.pais === 'Espanha') score += 20;
  else score += 5;

  // 2. Cargo (Vendas, Comercial, Operacoes, Servicos, Gestao)
  const cargoNoTitulo = CARGO_KW.some(kw => tituloLow.includes(kw));
  if (cargoNoTitulo) score += 35;
  else if (CARGO_KW.some(kw => texto.includes(kw))) score += 15;

  // 3. Setor (Telecom, Fibra, TV, Operadoras)
  const setorMatch = SETOR_KW.some(kw => texto.includes(kw));
  if (setorMatch) score += 30;

  // 4. Idioma PT/ES ou Visto/Relocacao
  if (vaga.idioma === 'PT' || vaga.idioma === 'ES') score += 10;
  if (vaga.aceita_visto_ou_remoto) score += 5;

  return Math.min(score, 100);
}

async function fetchLinkedIn(keywords, location, paisForcado, idioma) {
  const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}&start=0`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    const html = await res.text();
    const cards = html.match(/<li[\s\S]*?<\/li>/g) || [];
    const out = [];

    for (const card of cards) {
      const hrefMatch = card.match(/href="(https:\/\/[^"]*linkedin\.com\/jobs\/view\/[^"]+)"/);
      const titleMatch = card.match(/class="base-search-card__title"[^>]*>([\s\S]*?)<\/h3>/);
      const compMatch = card.match(/class="base-search-card__subtitle"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/);
      const locMatch = card.match(/class="job-search-card__location"[^>]*>([\s\S]*?)<\/span>/);
      const urnMatch = card.match(/data-entity-urn="urn:li:jobPosting:(\d+)"/);

      if (!hrefMatch || !titleMatch) continue;
      const titulo = decodeHtml(titleMatch[1].replace(/<[^>]+>/g, ''));
      const empresa = compMatch ? decodeHtml(compMatch[1].replace(/<[^>]+>/g, '')) : 'Empresa via LinkedIn';
      const localizacao = locMatch ? decodeHtml(locMatch[1].replace(/<[^>]+>/g, '')) : location;
      const jobUrl = decodeHtml(hrefMatch[1]).split('?')[0];
      const id = urnMatch ? `li_${urnMatch[1]}` : `li_${Buffer.from(jobUrl).toString('base64url').slice(0, 16)}`;

      out.push({
        id,
        titulo,
        empresa,
        pais: paisForcado || classificarPais(localizacao),
        localizacao,
        fonte: `LinkedIn (${idioma})`,
        idioma,
        url: jobUrl,
        salario: '',
        aceita_visto_ou_remoto: true,
        motivo_visto: paisForcado === 'Portugal' ? 'Portugal (Visto D3)' : 'Espanha (Visto PAC)',
        descricao: `${titulo} ${empresa} ${keywords}`,
        tags: keywords,
        data_publicacao: new Date().toISOString()
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchNetEmpregos(chaves) {
  const url = `https://www.net-empregos.com/pesquisa-empregos.asp?chaves=${encodeURIComponent(chaves)}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    const buf = await res.arrayBuffer();
    const html = new TextDecoder('iso-8859-1').decode(buf);
    const regex = /<a class="oferta-link"[^>]*href=([^\s>]+)[^>]*>([\s\S]*?)<\/a>/g;
    const out = [];
    let m;
    while ((m = regex.exec(html)) !== null && out.length < 15) {
      const rel = m[1].replace(/["']/g, '');
      const titulo = decodeHtml(m[2].replace(/<[^>]+>/g, ''));
      if (!titulo || rel.includes('ofertas-emprego')) continue;
      const fullUrl = rel.startsWith('http') ? rel : `https://www.net-empregos.com${rel.startsWith('/') ? '' : '/'}${rel}`;
      const idMatch = rel.match(/\/(\d+)\//);
      out.push({
        id: idMatch ? `ne_${idMatch[1]}` : `ne_${out.length}_${chaves}`,
        titulo,
        empresa: 'Empresa em Portugal (Net-Empregos)',
        pais: 'Portugal',
        localizacao: 'Portugal',
        fonte: 'Net-Empregos (PT)',
        idioma: 'PT',
        url: fullUrl,
        salario: '',
        aceita_visto_ou_remoto: true,
        motivo_visto: 'Em Português • Portugal (D3)',
        descricao: `${titulo} ${chaves}`,
        tags: chaves,
        data_publicacao: new Date().toISOString()
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchLandingJobsFiltered() {
  try {
    const res = await fetch('https://landing.jobs/api/v1/jobs?limit=40');
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    const out = [];
    for (const j of data) {
      const locs = (j.locations || []).map(l => `${l.city || ''} ${l.country_code || ''}`).join(', ');
      const countryCode = j.locations?.[0]?.country_code || '';
      const pais = classificarPais(locs, countryCode);
      const tituloLow = (j.title || '').toLowerCase();
      if (EXCLUIR_TI_PURO.some(kw => tituloLow.includes(kw))) continue;
      if (!CARGO_KW.some(kw => tituloLow.includes(kw))) continue;

      const texto = `${j.title} ${j.role_description || ''} ${j.main_requirements || ''}`.toLowerCase();
      const hasReloc = Boolean(j.relocation_paid) || texto.includes('visa') || texto.includes('relocation') || Boolean(j.remote);
      out.push({
        id: `lj_${j.id}`,
        titulo: j.title,
        empresa: j.company_name || 'Empresa via Landing.jobs',
        pais,
        localizacao: locs || pais,
        fonte: 'Landing.jobs (EN)',
        idioma: 'EN',
        url: j.url,
        salario: (j.gross_salary_low && j.gross_salary_high) ? `${j.currency_code || 'EUR'} ${j.gross_salary_low}-${j.gross_salary_high}` : '',
        aceita_visto_ou_remoto: hasReloc,
        motivo_visto: j.relocation_paid ? 'Relocação Paga (PT/EU)' : (j.remote ? 'Remoto / Internacional' : 'Portugal/UE (D3)'),
        descricao: `${j.role_description || ''} ${j.main_requirements || ''}`,
        tags: (j.tags || []).join(' '),
        data_publicacao: j.published_at || new Date().toISOString()
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchJooble(keywords, countryHost, pais) {
  const key = process.env.JOOBLE_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch(`https://${countryHost}/api/${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keywords, page: 1 })
    });
    const json = await res.json();
    return (json.jobs || []).slice(0, 20).map((j, idx) => ({
      id: `jb_${pais}_${j.id || idx}`,
      titulo: decodeHtml(j.title || ''),
      empresa: decodeHtml(j.company || `Empresa (${pais})`),
      pais,
      localizacao: decodeHtml(j.location || pais),
      fonte: `Jooble (${pais === 'Portugal' ? 'PT' : 'ES'})`,
      idioma: pais === 'Portugal' ? 'PT' : 'ES',
      url: j.link,
      salario: j.salary || '',
      aceita_visto_ou_remoto: true,
      motivo_visto: pais === 'Portugal' ? 'Portugal (Visto D3)' : 'Espanha (Visto PAC)',
      descricao: `${j.title || ''} ${j.snippet || ''}`,
      tags: keywords,
      data_publicacao: j.updated || new Date().toISOString()
    }));
  } catch {
    return [];
  }
}

export async function coletarVagas() {
  const listas = await Promise.all([
    fetchNetEmpregos('gestor comercial'),
    fetchNetEmpregos('telecomunicacoes'),
    fetchNetEmpregos('diretor comercial'),
    fetchNetEmpregos('gestor operacoes'),
    fetchNetEmpregos('chefe vendas'),
    fetchLinkedIn('Gestor Comercial Telecom', 'Portugal', 'Portugal', 'PT'),
    fetchLinkedIn('Gestor de Vendas Regional', 'Portugal', 'Portugal', 'PT'),
    fetchLinkedIn('Gestor de Operações Serviços', 'Portugal', 'Portugal', 'PT'),
    fetchLinkedIn('Gerente Ventas Telecomunicaciones', 'Spain', 'Espanha', 'ES'),
    fetchLinkedIn('Jefe de Ventas Telecom', 'Spain', 'Espanha', 'ES'),
    fetchJooble('gestor comercial telecom', 'pt.jooble.org', 'Portugal'),
    fetchJooble('gerente ventas telecom', 'es.jooble.org', 'Espanha'),
    fetchLandingJobsFiltered()
  ]);

  const mapa = new Map();
  for (const lista of listas) {
    for (const raw of lista) {
      const score = calcularScore(raw);
      if (score < 25) continue; // descarta vagas fora do ramo
      const { descricao, tags, ...limpa } = raw;
      if (!mapa.has(limpa.id) || mapa.get(limpa.id).score < score) {
        mapa.set(limpa.id, { ...limpa, score });
      }
    }
  }

  const todas = Array.from(mapa.values());
  todas.sort((a, b) => b.score - a.score);
  return todas;
}
