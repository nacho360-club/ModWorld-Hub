// Robot de avisos de ModWorld Hub.
// GitHub lo ejecuta cada 5 minutos: busca avisos nuevos en Firebase y los manda a los telefonos.
// La clave secreta NO esta en este archivo: viene del "secret" FIREBASE_SERVICE_ACCOUNT de GitHub.
const admin = require('firebase-admin');

const LINK = 'https://nacho360-club.github.io/ModWorld-Hub/';
const MAX_PER_RUN = 5;

const TEXT = {
  es: {
    comment: 'comentó en tu publicación',
    reply: 'respondió tu comentario',
    follow: 'empezó a seguirte',
    like: 'le dio Me gusta a tu publicación',
    message: 'te envió un mensaje',
    newmod: 'publicó algo nuevo',
    request: 'pidió tu aprobación',
    decision: 'respondió tu pedido',
    other: 'te envió un aviso',
    more: 'avisos nuevos en ModWorld Hub'
  },
  en: {
    comment: 'commented on your post',
    reply: 'replied to your comment',
    follow: 'started following you',
    like: 'liked your post',
    message: 'sent you a message',
    newmod: 'posted something new',
    request: 'asked for your approval',
    decision: 'answered your request',
    other: 'sent you a notice',
    more: 'new alerts in ModWorld Hub'
  }
};

function body(n, lang) {
  const T = TEXT[lang] || TEXT.es;
  const base = '@' + (n.from || '') + ' ' + (T[n.type] || T.other);
  return n.text && n.type !== 'follow' ? base + ': ' + String(n.text).slice(0, 100) : base;
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('Falta el secret FIREBASE_SERVICE_ACCOUNT en GitHub.');
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
  const db = admin.firestore();
  const fm = admin.messaging();

  const tokens = await db.collection('pushTokens').get();
  console.log('Telefonos registrados:', tokens.size);
  let sent = 0;

  for (const d of tokens.docs) {
    const t = d.data();
    if (!t.token || !t.handle) continue;
    const lang = t.lang === 'en' ? 'en' : 'es';
    const since = Number(t.lastPush || t.at || 0);
    const q = await db.collection('notifs/' + t.handle + '/items')
      .where('at', '>', since).orderBy('at', 'asc').limit(30).get();
    if (q.empty) continue;

    const all = q.docs.map((x) => Object.assign({ id: x.id }, x.data()));
    const newest = all[all.length - 1].at;
    const unread = all.filter((n) => !n.read);
    const list = unread.slice(-MAX_PER_RUN);
    const msgs = [];
    if (unread.length > MAX_PER_RUN) {
      msgs.push({ title: 'ModWorld Hub', body: unread.length + ' ' + (TEXT[lang].more), nid: 'sum' + newest });
    }
    list.forEach((n) => msgs.push({ title: 'ModWorld Hub', body: body(n, lang), nid: n.id }));

    let dead = false;
    for (const m of msgs) {
      try {
        await fm.send({
          token: t.token,
          data: { title: m.title, body: m.body, nid: String(m.nid), url: LINK },
          webpush: { headers: { Urgency: 'high', TTL: '86400' } }
        });
        sent++;
      } catch (e) {
        console.log('No se pudo enviar a', t.handle, '-', e.code || e.message);
        if (/registration-token-not-registered|invalid-registration-token/.test(e.code || '')) { dead = true; break; }
      }
    }
    if (dead) await d.ref.delete();
    else await d.ref.update({ lastPush: newest });
  }
  console.log('Avisos enviados:', sent);
}

main().catch((e) => { console.error(e); process.exit(1); });
