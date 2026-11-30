/** Quick read-only check of the locally running AudioBridge backend. Node 20+. */
const base = (process.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');
const expected = [
  ['GET', '/health'],
  ['POST', '/auth/register'],
  ['POST', '/auth/verify-email'],
  ['POST', '/auth/resend-code'],
  ['POST', '/auth/login'],
  ['POST', '/auth/refresh'],
  ['POST', '/auth/forgot-password'],
  ['POST', '/auth/reset-password'],
  ['GET', '/auth/me'],
  ['GET', '/projects'],
  ['POST', '/projects/upload'],
  ['PATCH', '/projects/{id}'],
  ['DELETE', '/projects/{id}'],
  ['GET', '/projects/{id}'],
  ['GET', '/projects/{id}/stream'],
  ['POST', '/projects/{id}/subtitles/generate'],
  ['POST', '/projects/{id}/subtitles/cancel'],
  ['GET', '/projects/{id}/subtitles/versions'],
  ['GET', '/projects/{id}/subtitles/versions/{version_id}'],
  ['POST', '/projects/{id}/subtitles/versions/{version_id}/improve'],
  ['POST', '/projects/{id}/subtitles/translate'],
  ['PUT', '/projects/{id}/subtitles/versions/{version_id}/segments'],
  ['GET', '/projects/{id}/subtitles/versions/{version_id}/export'],
];
function norm(value){return value.replace(/\{[^}]+\}/g,'{id}').replace(/\/$/,'') || '/';}
async function main(){
  let health, spec;
  try {
    const h = await fetch(`${base}/health`, {signal:AbortSignal.timeout(8000)});
    health = h.ok ? await h.json() : {http:h.status};
    const r=await fetch(`${base}/openapi.json`, {signal:AbortSignal.timeout(8000)});
    if (!r.ok) throw new Error(`OpenAPI HTTP ${r.status}`);
    spec=await r.json();
  } catch(error){
    console.error(`❌ Не вдалося підключитися до ${base}: ${error.message}`);
    console.error('Перевірте: Docker Desktop запущений; у папці backend виконайте docker compose ps.');
    process.exitCode=1;return;
  }
  console.log(`API: ${base} | health: ${JSON.stringify(health)}`);
  const paths=new Map(Object.entries(spec.paths || {}).map(([p,operations])=>[norm(p),Object.keys(operations).map(op=>op.toUpperCase())]));
  let missing=0;
  for(const [method,p] of expected){
    const ok=paths.get(norm(p))?.includes(method.toUpperCase());
    console.log(`${ok?'✅':'❌'} ${method} ${p}`);
    if(!ok)missing++;
  }
  if(missing){console.error(`Відсутні ${missing} маршрути. Перевірте версію бекенду в GitHub /docs.`);process.exitCode=1;}
  else console.log('✅ Необхідні маршрути наявні. Це перевірка контракту, а не повний тест авторизації та завантаження.');
}
await main();
