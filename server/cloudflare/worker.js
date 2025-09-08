
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/lb/top') {
      const raw = await env.LB_KV.get('lb:times');
      const list = raw ? JSON.parse(raw) : [];
      list.sort((a,b)=> (a.ms||999999)-(b.ms||999999));
      return new Response(JSON.stringify(list.slice(0,50)), { headers: { 'Content-Type':'application/json', 'Access-Control-Allow-Origin':'*' } });
    }
    if (request.method === 'POST' && url.pathname === '/lb/submit') {
      const body = await request.json().catch(()=>({}));
      const row = { nickname: String(body.nickname||'Player').slice(0,24), ms: Math.max(1, parseInt(body.ms||0)), t: Date.now() };
      // profanity filter minimal
      if (/(fuck|shit|cunt|bitch)/i.test(row.nickname)) row.nickname = 'Player';
      let raw = await env.LB_KV.get('lb:times'); let list = raw ? JSON.parse(raw) : [];
      list.push(row); list.sort((a,b)=> (a.ms||999999)-(b.ms||999999)); list = list.slice(0,200);
      await env.LB_KV.put('lb:times', JSON.stringify(list));
      return new Response(JSON.stringify({ok:true}), { headers: { 'Content-Type':'application/json', 'Access-Control-Allow-Origin':'*' } });
    }
    if (request.method === 'OPTIONS') {
      return new Response('', { headers: {
        'Access-Control-Allow-Origin':'*',
        'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers':'Content-Type'
      }});
    }
    return new Response('Not found', { status: 404 });
  }
}
